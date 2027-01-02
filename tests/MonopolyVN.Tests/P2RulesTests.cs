using System.Text.Json;
using MonopolyVN.Core.AI;
using MonopolyVN.Core.Engine;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Tests;

public class P2RulesTests
{
    public static GameConfig CustomRules() => new()
    {
        EnableEvenBuilding = false, EnableEvenSelling = false, BuildingRefundPercent = 75,
        JailForcedPaymentTurns = 2, JailAmnestyTurns = 4,
        AuctionStartingBid = 350, AuctionBidIncrement = 75,
        AllowFirstLapDeposits = true, MortgagePercent = 60, MortgageInterestPercent = 20
    };

    private static MonopolyEngine Start(GameConfig? config = null)
        => MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(3), config ?? CustomRules(), seed: 47);

    private static List<PropertyState> OwnGroup(MonopolyEngine engine)
    {
        var group = engine.GetGroupProperties(engine.State.ColorGroups[0].Id);
        foreach (var prop in group) prop.OwnerId = "p1";
        return group;
    }

    [Theory]
    [InlineData(true, true)]
    [InlineData(true, false)]
    [InlineData(false, true)]
    [InlineData(false, false)]
    public void EvenRules_AreIndependent_AndKeepMonopolyAndSupplyConstraints(bool build, bool sell)
    {
        var engine = Start(new() { EnableEvenBuilding = build, EnableEvenSelling = sell });
        var group = OwnGroup(engine);
        group[0].Houses = 1;
        Assert.Equal(!build, engine.CanBuildHouse("p1", group[0].TileIndex));
        Assert.False(engine.CanSellHouse("p1", group[1].TileIndex)); // no building to sell
        group[1].Houses = 1;
        group[0].Houses = 2;
        Assert.Equal(!sell, engine.CanSellHouse("p1", group[1].TileIndex));
        group[1].OwnerId = "p2";
        Assert.False(engine.CanBuildHouse("p1", group[0].TileIndex));
        group[1].OwnerId = "p1";
        engine.State.HousesRemaining = 0;
        Assert.False(engine.CanBuildHouse("p1", group[0].TileIndex));
    }

    [Fact]
    public void UnevenBuilding_CanReachHotel_AndDowngradeStillNeedsFourHouses()
    {
        var engine = Start();
        var group = OwnGroup(engine);
        for (var level = 0; level < 5; level++) Assert.True(engine.BuildHouse("p1", group[0].TileIndex));
        Assert.Equal(5, group[0].Houses);
        Assert.Equal(0, group[1].Houses);
        Assert.False(engine.BuildHouse("p1", group[0].TileIndex));
        engine.State.HousesRemaining = 3;
        Assert.False(engine.SellHouse("p1", group[0].TileIndex));
        engine.State.HousesRemaining = 4;
        Assert.True(engine.SellHouse("p1", group[0].TileIndex));
        Assert.Equal(4, group[0].Houses);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(35)]
    [InlineData(100)]
    public void BuildingRefund_UsesBasePrice_AndFiniteBankPaysOnlyAvailable(int percent)
    {
        var config = CustomRules();
        config.BuildingRefundPercent = percent;
        config.UnlimitedBankMoney = false;
        var engine = Start(config);
        var prop = OwnGroup(engine)[0];
        prop.Houses = 1;
        var refund = engine.State.Tiles[prop.TileIndex].HouseCost * percent / 100;
        Assert.Equal(refund, engine.GetBuildingRefund(prop.TileIndex));
        engine.State.BankMoney = 7;
        var cash = engine.GetPlayer("p1")!.Money;
        Assert.True(engine.SellHouse("p1", prop.TileIndex));
        Assert.Equal(cash + Math.Min(refund, 7), engine.GetPlayer("p1")!.Money);
    }

    [Fact]
    public void MortgageAndRedemption_UseConfiguredRates_AndLiquidityCrisisWaivesFee()
    {
        var engine = Start();
        var prop = OwnGroup(engine)[0];
        var tile = engine.State.Tiles[prop.TileIndex];
        tile.Price = 1001;
        var player = engine.GetPlayer("p1")!;
        var cash = player.Money;
        var worth = engine.CalculateNetWorth("p1");
        Assert.Equal(600, engine.GetMortgageValue(tile.Index));
        Assert.Equal(720, engine.GetEffectiveUnmortgageCost(tile.Index));
        Assert.True(engine.MortgageProperty("p1", tile.Index));
        Assert.Equal(cash + 600, player.Money);
        Assert.Equal(worth - 1001 + 600 + 600, engine.CalculateNetWorth("p1"));
        Assert.True(engine.UnmortgageProperty("p1", tile.Index));
        Assert.Equal(cash - 120, player.Money);
        engine.State.Config.MortgagePercent = 51;
        engine.State.Config.MortgageInterestPercent = 7;
        Assert.Equal(546, engine.GetEffectiveUnmortgageCost(tile.Index)); // 510 + ceil(35.7)
        engine.State.ActiveMarketEvent = new() { Type = MarketEventType.LiquidityCrisis };
        Assert.Equal(510, engine.GetEffectiveUnmortgageCost(tile.Index));
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(true, false)]
    [InlineData(false, true)]
    [InlineData(true, true)]
    public void FirstLapSavings_AreIndependentOfFirstLapBuying_AndBankingGate(bool allow, bool buy)
    {
        var engine = Start(new() { AllowFirstLapDeposits = allow, RequireFirstLapToBuy = buy });
        Assert.Equal(allow, engine.DepositToBank("p1", 1000));
        engine.State.Config.EnableBanking = false;
        Assert.False(engine.DepositToBank("p1", 1000));
        engine.State.Config.EnableBanking = true;
        engine.GetPlayer("p1")!.LapsCompleted = 1;
        Assert.True(engine.DepositToBank("p1", 1000));
    }

    [Theory]
    [InlineData(0, 500, true)]
    [InlineData(1, 500, false)]
    [InlineData(2, 100, true)]
    [InlineData(3, 100, false)]
    [InlineData(3, 500, false)]
    public void Jail_CustomThresholds_ForcePaymentBeforeAmnesty(int completed, int cash, bool stays)
    {
        var engine = Start();
        var player = engine.State.CurrentPlayer;
        player.InJail = true;
        player.Position = engine.State.JailIndex;
        player.JailTurns = completed;
        player.Money = cash;
        engine.RollBothDice(1, 2);
        Assert.Equal(stays, player.InJail);
        Assert.Equal(!stays && cash >= 500 ? cash - 500 : cash, player.Money);
    }

    [Fact]
    public void Auction_ConfiguredMinimumAndIncrement_AreEnforced_AndOverflowCannotBid()
    {
        var config = CustomRules();
        config.EnableAuction = true;
        config.RequireFirstLapToBuy = false;
        var engine = Start(config);
        engine.RollBothDice(1, 2);
        engine.SkipPendingProperty();
        var auction = engine.State.Auction!;
        Assert.Equal(350, engine.GetMinimumAuctionBid());
        Assert.False(engine.PlaceAuctionBid(auction.CurrentBidderId!, 349));
        Assert.True(engine.PlaceAuctionBid(auction.CurrentBidderId!, 350));
        Assert.Equal(425, engine.GetMinimumAuctionBid());
        Assert.False(engine.PlaceAuctionBid(auction.CurrentBidderId!, 424));
        Assert.True(engine.PlaceAuctionBid(auction.CurrentBidderId!, 425));
        auction.HighestBid = int.MaxValue;
        Assert.Equal((long)int.MaxValue + 75, engine.GetMinimumAuctionBid());
        Assert.False(engine.PlaceAuctionBid(auction.CurrentBidderId!, 1));
    }

    [Fact]
    public void Bot_UsesConfiguredAuctionMinimum()
    {
        var engine = Start(new() { EnableAuction = true, RequireFirstLapToBuy = false, AuctionStartingBid = 251, AuctionBidIncrement = 73 });
        engine.RollBothDice(1, 2);
        engine.SkipPendingProperty();
        var bot = engine.GetPlayer(engine.State.Auction!.CurrentBidderId)!;
        bot.IsBot = true;
        bot.BotDifficulty = BotDifficulty.Hard;
        BotAiPlayer.PerformStep(engine);
        Assert.Equal(251, engine.State.Auction!.HighestBid);
        engine.GetPlayer(engine.State.Auction.CurrentBidderId)!.IsBot = true;
        BotAiPlayer.PerformStep(engine);
        Assert.Equal(324, engine.State.Auction.HighestBid);
    }

    [Fact]
    public void Config_SaveLoadAndLegacyDefaults_PreserveAllP2Rules()
    {
        var config = CustomRules();
        var loaded = MonopolyEngine.LoadFromJson(Start(config).SerializeState())!;
        Assert.Equal(JsonSerializer.Serialize(config), JsonSerializer.Serialize(loaded.State.Config));
        var legacy = JsonSerializer.Deserialize<GameConfig>("{}")!;
        Assert.Equal(JsonSerializer.Serialize(GameRulePresets.Create("pro")), JsonSerializer.Serialize(legacy));
        foreach (var preset in new[] { "pro", "classic", "blitz" })
        {
            var reset = GameRulePresets.Create(preset);
            Assert.True(reset.EnableEvenBuilding && reset.EnableEvenSelling);
            Assert.Equal(50, reset.BuildingRefundPercent);
            Assert.Equal(50, reset.MortgagePercent);
            Assert.Equal(10, reset.MortgageInterestPercent);
            Assert.Equal(3, reset.JailForcedPaymentTurns);
            Assert.Equal(5, reset.JailAmnestyTurns);
            Assert.Equal(100, reset.AuctionStartingBid);
            Assert.Equal(100, reset.AuctionBidIncrement);
            Assert.False(reset.AllowFirstLapDeposits);
        }
    }

    [Fact]
    public void Config_InvalidValues_AreNormalizedBeforeUseOrTransmission()
    {
        var config = new GameConfig { JailForcedPaymentTurns = 8, JailAmnestyTurns = 2, BuildingRefundPercent = -1, MortgagePercent = 101, MortgageInterestPercent = -1, AuctionStartingBid = 0, AuctionBidIncrement = int.MaxValue };
        Assert.Equal(8, config.JailAmnestyTurns);
        Assert.Equal(0, config.BuildingRefundPercent);
        Assert.Equal(100, config.MortgagePercent);
        Assert.Equal(0, config.MortgageInterestPercent);
        Assert.Equal(1, config.AuctionStartingBid);
        Assert.Equal(1_000_000, config.AuctionBidIncrement);
    }
}
