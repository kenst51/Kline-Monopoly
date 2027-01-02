using System.Text.Json;
using MonopolyVN.Core.Engine;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Tests;

public class RuleConfigurationTests
{
    private static MonopolyEngine Start(GameConfig? config = null)
        => MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(3), config ?? new(), seed: 47);

    private static List<PropertyState> OwnGroup(MonopolyEngine engine, int level = 0)
    {
        var group = engine.GetGroupProperties(engine.State.ColorGroups[0].Id);
        foreach (var property in group)
        {
            property.OwnerId = "p1";
            property.Houses = level;
        }
        return group;
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(false, true)]
    [InlineData(true, false)]
    [InlineData(true, true)]
    public void Supplies_AreIndependent_WhenStocksAreEmpty(bool houses, bool hotels)
    {
        var engine = Start(new() { UnlimitedHouses = houses, UnlimitedHotels = hotels });
        var group = OwnGroup(engine);
        var index = group[0].TileIndex;
        engine.State.HousesRemaining = 0;
        engine.State.HotelsRemaining = 0;

        Assert.Equal(houses, engine.BuildHouse("p1", index));
        Assert.Equal(0, engine.State.HousesRemaining);
        Assert.Equal(0, engine.State.HotelsRemaining);

        foreach (var property in group) property.Houses = 4;
        Assert.Equal(hotels, engine.BuildHouse("p1", index, Tier5BuildingType.Hotel));
        Assert.Equal(hotels && !houses ? 4 : 0, engine.State.HousesRemaining);
        Assert.Equal(0, engine.State.HotelsRemaining);

        group[0].Houses = 5;
        group[0].BuildingType = Tier5BuildingType.Hotel;
        engine.State.HousesRemaining = 0;
        Assert.Equal(houses, engine.SellHouse("p1", index));
        Assert.Equal(0, engine.State.HousesRemaining);
        Assert.Equal(houses && !hotels ? 1 : 0, engine.State.HotelsRemaining);
    }

    [Theory]
    [InlineData(false, false, false)]
    [InlineData(false, true, false)]
    [InlineData(true, false, false)]
    [InlineData(true, true, false)]
    [InlineData(false, false, true)]
    [InlineData(false, true, true)]
    [InlineData(true, false, true)]
    [InlineData(true, true, true)]
    public void Supplies_BuildUpgradeDowngradeAndExit_PreserveStock(bool houses, bool hotels, bool bankruptcy)
    {
        var engine = Start(new() { UnlimitedHouses = houses, UnlimitedHotels = hotels });
        var group = OwnGroup(engine);
        var startHouses = engine.State.HousesRemaining;
        var startHotels = engine.State.HotelsRemaining;
        engine.GetPlayer("p1")!.Money = 1_000_000;
        for (var level = 0; level < 4; level++)
            foreach (var property in group) Assert.True(engine.BuildHouse("p1", property.TileIndex));

        var index = group[0].TileIndex;
        Assert.True(engine.BuildHouse("p1", index, Tier5BuildingType.Hotel));
        Assert.Equal(hotels ? startHotels : startHotels - 1, engine.State.HotelsRemaining);
        Assert.True(engine.SellHouse("p1", index));
        Assert.Equal(startHotels, engine.State.HotelsRemaining);
        Assert.Equal(houses ? startHouses : startHouses - group.Count * 4, engine.State.HousesRemaining);
        Assert.True(engine.BuildHouse("p1", index));

        if (bankruptcy) engine.DeclareBankruptcy("p1");
        else engine.Surrender("p1");
        Assert.Equal(startHouses, engine.State.HousesRemaining);
        Assert.Equal(startHotels, engine.State.HotelsRemaining);
        Assert.All(group, property =>
        {
            Assert.Equal(0, property.Houses);
            Assert.Equal(Tier5BuildingType.None, property.BuildingType);
        });
    }

    [Fact]
    public void UnlimitedSupply_StillRequiresMonopolyEvenBuildingAndLevelLimit()
    {
        var engine = Start(new() { UnlimitedHouses = true, UnlimitedHotels = true });
        var group = OwnGroup(engine);
        var index = group[0].TileIndex;
        group[1].OwnerId = "p2";
        Assert.False(engine.BuildHouse("p1", index));
        group[1].OwnerId = "p1";
        Assert.True(engine.BuildHouse("p1", index));
        Assert.False(engine.BuildHouse("p1", index));
        group.ForEach(property => property.Houses = 5);
        Assert.False(engine.BuildHouse("p1", index));
    }

    [Theory]
    [InlineData(1000, 1000, 4000)]
    [InlineData(300, 300, 4700)]
    [InlineData(0, 0, 5000)]
    public void Withdraw_OnlyDebitsActualPayment_AndConservesMoney(int bankCash, int received, int remaining)
    {
        var engine = Start(new() { UnlimitedBankMoney = false });
        var player = engine.GetPlayer("p1")!;
        player.BankDeposit = 5000;
        player.Money = 2000;
        engine.State.BankMoney = bankCash;

        Assert.Equal(received > 0, engine.ExecuteOnlineAction(new()
        {
            Type = OnlineActionType.WithdrawBank, ActorPlayerId = "p1", Amount = 1000
        }));
        Assert.Equal(2000 + received, player.Money);
        Assert.Equal(remaining, player.BankDeposit);
        Assert.Equal(bankCash - received, engine.State.BankMoney);
        Assert.Equal(7000, player.Money + player.BankDeposit);
    }

    [Fact]
    public void PlayerLoanSwitch_IsIndependentOfBanking_AndEnforcedForOnlineActions()
    {
        var engine = Start(new() { EnableBanking = false, EnablePlayerLoans = false });
        var action = new OnlineGameAction
        {
            Type = OnlineActionType.ProposePlayerLoan, ActorPlayerId = "p1", StringArg = "p2", Amount = 1000, IntArg = 5
        };
        Assert.False(engine.ExecuteOnlineAction(action));
        Assert.Null(engine.State.PendingLoanRequest);
        engine.State.Config.EnablePlayerLoans = true;
        Assert.True(engine.ExecuteOnlineAction(action));
        engine.State.Config.EnablePlayerLoans = false;
        Assert.False(engine.AcceptPlayerLoan());
        Assert.Null(engine.State.PendingLoanRequest);
        engine.State.Config.EnablePlayerLoans = true;
        Assert.True(engine.ExecuteOnlineAction(action));
        Assert.True(engine.AcceptPlayerLoan());
        Assert.Single(engine.State.ActivePlayerLoans);
    }

    [Theory]
    [InlineData("discount")]
    [InlineData("deferred")]
    [InlineData("bail")]
    [InlineData("shares")]
    public void AdvancedTradeSwitch_RejectsValidAdvancedTerms_ButAllowsBasicTrade(string term)
    {
        var engine = Start();
        engine.State.Properties[1].OwnerId = "p1";
        var offer = new TradeOffer { FromPlayerId = "p1", ToPlayerId = "p2", PropertiesOffered = [1], CashRequested = 500 };
        switch (term)
        {
            case "discount": offer.RentDiscountPercentOffered = 25; offer.RentDiscountUsesOffered = 1; break;
            case "deferred": offer.DeferredCashOffered = 500; break;
            case "bail":
                engine.GetPlayer("p1")!.Position = engine.State.JailIndex;
                engine.GetPlayer("p2")!.InJail = true;
                offer.IncludesBailout = true;
                break;
            case "shares":
                engine.State.Properties[3].OwnerId = "p2";
                engine.State.Properties[3].ShareholderPlayerId = "p1";
                offer.SharesOffered = [3];
                break;
        }
        Assert.True(engine.ProposeTrade(offer));
        engine.State.Config.EnableAdvancedTrades = false;
        Assert.False(engine.AcceptTrade());
        Assert.Null(engine.State.PendingTrade);
        Assert.False(engine.ExecuteOnlineAction(new() { Type = OnlineActionType.ProposeTrade, ActorPlayerId = "p1", TradeOffer = offer }));
        Assert.Null(engine.State.PendingTrade);
        Assert.True(engine.ProposeTrade(new() { FromPlayerId = "p1", ToPlayerId = "p2", PropertiesOffered = [1], CashRequested = 500 }));
        Assert.True(engine.AcceptTrade());
        Assert.Equal("p2", engine.State.Properties[1].OwnerId);
    }

    [Theory]
    [InlineData("pro")]
    [InlineData("classic")]
    [InlineData("blitz")]
    public void Presets_AreCompleteFreshConfigs_WithAgreedDefaults(string preset)
    {
        var edited = GameRulePresets.Create(preset);
        edited.StartingMoney = 30000;
        edited.JailBail = 2000;
        edited.CustomBankBaseMoney = 90000;
        edited.UnlimitedHouses = edited.UnlimitedHotels = true;
        edited.LoanInterestRatePercent = 25;
        edited.DebtLimit = -8000;
        var reset = GameRulePresets.Create(preset);
        Assert.Equal(15000, reset.StartingMoney);
        Assert.Equal(500, reset.JailBail);
        Assert.Equal(GameConfig.DefaultBankBaseMoney, reset.CustomBankBaseMoney);
        Assert.Equal(10, reset.LoanInterestRatePercent);
        Assert.Equal(-5000, reset.DebtLimit);
        Assert.False(reset.UnlimitedHouses);
        Assert.False(reset.UnlimitedHotels);
        Assert.Equal(preset != "classic", reset.EnablePlayerLoans);
        Assert.Equal(preset != "classic", reset.EnableAdvancedTrades);
        Assert.Equal(preset == "blitz", reset.EnableFreeParkingJackpot);
        Assert.Equal(preset == "blitz" ? 20 : 0, reset.MaxRounds);
    }

    [Fact]
    public void Config_LobbyJsonAndSaveLoad_PreserveRules_AndLegacyDefaults()
    {
        var config = new GameConfig { UnlimitedHouses = true, UnlimitedHotels = true, EnablePlayerLoans = false, EnableAdvancedTrades = false, JailBail = 1250 };
        var lobby = JsonSerializer.Deserialize<GameConfig>(JsonSerializer.Serialize(config))!;
        var engine = Start(lobby);
        var loaded = MonopolyEngine.LoadFromJson(engine.SerializeState())!;
        Assert.True(loaded.State.Config.UnlimitedHouses);
        Assert.True(loaded.State.Config.UnlimitedHotels);
        Assert.False(loaded.State.Config.EnablePlayerLoans);
        Assert.False(loaded.State.Config.EnableAdvancedTrades);
        Assert.Equal(1250, loaded.State.Config.JailBail);
        var legacy = JsonSerializer.Deserialize<GameConfig>("{}")!;
        Assert.False(legacy.UnlimitedHouses);
        Assert.False(legacy.UnlimitedHotels);
        Assert.True(legacy.EnablePlayerLoans);
        Assert.True(legacy.EnableAdvancedTrades);
        legacy.JailBail = -1;
        Assert.Equal(0, legacy.JailBail);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1250)]
    public void JailBail_ControlsCardSaleNetWorthAndBailout(int bail)
    {
        var engine = Start(new() { JailBail = bail });
        var from = engine.GetPlayer("p1")!;
        var to = engine.GetPlayer("p2")!;
        from.GetOutOfJailCards.Add(new CardDefinition());
        var netWorth = engine.CalculateNetWorth(from.Id);
        Assert.True(engine.SellGetOutOfJailCard(from.Id));
        Assert.Equal(15000 + bail, from.Money);
        Assert.Equal(netWorth, engine.CalculateNetWorth(from.Id));
        from.Position = engine.State.JailIndex;
        to.InJail = true;
        Assert.True(engine.ProposeTrade(new() { FromPlayerId = from.Id, ToPlayerId = to.Id, IncludesBailout = true }));
        Assert.True(engine.AcceptTrade());
        Assert.False(to.InJail);
        Assert.Equal(15000, from.Money);
        engine.State.Config.JailBail = int.MaxValue;
        to.InJail = true;
        Assert.False(engine.ProposeTrade(new()
        {
            FromPlayerId = from.Id, ToPlayerId = to.Id, IncludesBailout = true, CashOffered = 100
        }));
    }
}
