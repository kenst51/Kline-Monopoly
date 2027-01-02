using System.Text.Json;
using MonopolyVN.Core.Engine;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Tests;

public class P3RulesTests
{
    public static GameConfig CustomRules()
    {
        var rules = P2RulesTests.CustomRules();
        rules.RequireFirstLapToBuy = false;
        rules.InsuranceFirstMinutePercent = 10;
        rules.InsuranceAdditionalMinuteStepPercent = 3;
        rules.InsuranceQuantitySurchargePercent = 25;
        rules.InsuranceMaxMinutes = 3;
        rules.ShareStakePercent = 40;
        rules.ShareBuyPricePercent = 30;
        rules.ShareCreditCrunchPricePercent = 20;
        rules.ShareBuybackPricePercent = 45;
        rules.RentMultiplierPercent = 150;
        rules.TaxMultiplierPercent = 75;
        rules.LoanCollateralPercent = 65;
        rules.MarketEventChancePercent = 80;
        rules.GetMarketEventRule(MarketEventType.TourismBoom).Weight = 9;
        rules.GetMarketEventRule(MarketEventType.TourismBoom).DurationSeconds = 321;
        return rules;
    }

    private static MonopolyEngine Start(GameConfig? config = null)
        => MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(3), config ?? CustomRules(), seed: 47);

    [Theory]
    [InlineData(1, 15)]
    [InlineData(2, 35)]
    [InlineData(3, 60)]
    [InlineData(4, 90)]
    [InlineData(5, 125)]
    public void Insurance_DefaultProgression_IsUnchanged(int minutes, int expected)
        => Assert.Equal(expected, Start(new()).GetConfiguredInsuranceTotalPercent(minutes));

    [Fact]
    public void Insurance_CustomCurveQuantityAndRenewal_ChargeConfiguredCost()
    {
        var engine = Start();
        engine.State.Tiles[1].Price = 1000;
        engine.State.Tiles[3].Price = 1000;
        var player = engine.State.CurrentPlayer;
        var before = player.Money;
        Assert.Equal(230, engine.GetLandInsuranceCost(1, 2, player.Id));
        Assert.True(engine.BuyOrExtendLandInsurance(player.Id, 1, 2));
        Assert.Equal(before - 230, player.Money);
        Assert.Equal(125, engine.GetLandInsuranceCost(3, 1, player.Id));
        Assert.True(engine.BuyOrExtendLandInsurance(player.Id, 3, 1));
        engine.State.Properties[1].InsuranceSecondsRemaining = 90;
        Assert.Equal(200, engine.GetLandInsuranceCost(1, 1, player.Id)); // (39 - 23)% × 1.25
        engine.ForceMarketEvent(MarketEventType.LiquidityCrisis, 10);
        Assert.Equal(160, engine.GetLandInsuranceCost(1, 1, player.Id));
        Assert.True(engine.BuyOrExtendLandInsurance(player.Id, 1, 1));
        Assert.Equal(150, engine.State.Properties[1].InsuranceSecondsRemaining);
        Assert.False(engine.BuyOrExtendLandInsurance(player.Id, 1, 1)); // ceil(150/60) already at cap
        Assert.False(engine.BuyOrExtendLandInsurance(player.Id, 5, int.MaxValue));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(40)]
    [InlineData(100)]
    public void Shares_ConfiguredStake_ConservesRentAndAppliesHolderDiscount(int stake)
    {
        var config = CustomRules();
        config.ShareStakePercent = stake;
        var engine = Start(config);
        var owner = engine.GetPlayer("p1")!;
        var holder = engine.GetPlayer("p2")!;
        var visitor = engine.GetPlayer("p3")!;
        engine.State.Properties[6].OwnerId = owner.Id;
        engine.State.Tiles[6].Price = 1000;
        var ownerBefore = owner.Money;
        Assert.Equal(300, engine.GetShareBuyPrice(6));
        Assert.True(engine.BuyPropertyShare(holder.Id, 6));
        Assert.Equal(ownerBefore + 300, owner.Money);
        engine.ForceMarketEvent(MarketEventType.CreditCrunch, 10);
        Assert.Equal(200, engine.GetShareBuyPrice(6));
        Assert.Equal(450, engine.GetShareBuybackPrice(6));
        engine.State.ActiveMarketEvent = null;
        var rent = engine.CalculateRent(6, 2);
        var dividend = (int)Math.Round(rent * stake / 100.0);
        var balances = new[] { owner.Money, holder.Money, visitor.Money };
        visitor.Position = 4;
        engine.State.CurrentPlayerIndex = 2;
        engine.RollBothDice(1, 1);
        Assert.Equal(balances[0] + rent - dividend, owner.Money);
        Assert.Equal(balances[1] + dividend, holder.Money);
        Assert.Equal(balances[2] - rent, visitor.Money);
        holder.Position = 4;
        engine.State.CurrentPlayerIndex = 1;
        engine.State.Phase = TurnPhase.WaitingForRoll;
        var cash = holder.Money;
        engine.RollBothDice(1, 1);
        Assert.Equal(cash - (int)Math.Round(rent * (100 - stake) / 100.0), holder.Money);
        Assert.True(engine.BuybackPropertyShare(owner.Id, 6));
        Assert.Null(engine.State.Properties[6].ShareholderPlayerId);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(75)]
    [InlineData(300)]
    public void RentMultiplier_AppliesToPropertyTransportUtilityAndMarket(int percent)
    {
        var engine = Start(new() { RentMultiplierPercent = percent });
        foreach (var index in new[] { 1, 5, 12 }) engine.State.Properties[index].OwnerId = "p1";
        foreach (var index in new[] { 1, 5, 12 })
        {
            engine.State.Config.RentMultiplierPercent = 100;
            var baseline = engine.CalculateRent(index, 7);
            engine.State.Config.RentMultiplierPercent = percent;
            Assert.Equal((int)Math.Round(baseline * percent / 100.0), engine.CalculateRent(index, 7));
        }
        engine.ForceMarketEvent(MarketEventType.MildRecession, 50);
        var marketRent = (int)Math.Round(engine.State.Tiles[1].Rents[0] * 0.7);
        Assert.Equal((int)Math.Round(marketRent * percent / 100.0), engine.CalculateRent(1, 7));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(75)]
    [InlineData(300)]
    public void TaxMultiplier_ChargesScaledBoardTaxAndParkingPot(int percent)
    {
        var engine = Start(new() { TaxMultiplierPercent = percent, EnableFreeParkingJackpot = true });
        var tax = engine.State.Tiles.First(tile => tile.Type == TileType.Tax);
        var expected = (int)Math.Round(tax.TaxAmount * percent / 100.0);
        var player = engine.State.CurrentPlayer;
        player.Position = tax.Index - 3;
        var cash = player.Money;
        engine.RollBothDice(1, 2);
        Assert.Equal(expected, engine.GetTaxAmount(tax.Index));
        Assert.Equal(cash - expected, player.Money);
        Assert.Equal(expected, engine.State.FreeParkingPot);
    }

    [Theory]
    [InlineData(0, 10000, 0)]
    [InlineData(65, 10000, 1300)]
    [InlineData(100, 500, 500)]
    public void Loans_CollateralRatioAndAbsoluteCap_AreBothEnforced(int percent, int cap, int expected)
    {
        var engine = Start(new() { LoanCollateralPercent = percent, MaxLoanCap = cap });
        engine.State.Properties[5].OwnerId = "p1"; // 2000K
        Assert.Equal(expected, engine.GetMaxLoanAllowed("p1"));
        Assert.False(engine.TakeBankLoan("p1", expected + 1));
        if (expected > 0) Assert.True(engine.TakeBankLoan("p1", expected));
        engine.State.Config.EnableBanking = false;
        Assert.Equal(0, engine.GetMaxLoanAllowed("p1"));
    }

    [Theory]
    [InlineData(0, MarketEventType.ConstructionStimulus)]
    [InlineData(6, MarketEventType.MaterialInflation)]
    [InlineData(12, MarketEventType.LocalLandBoom)]
    [InlineData(18, MarketEventType.GoldenInterestRate)]
    [InlineData(23, MarketEventType.MildRecession)]
    [InlineData(27, MarketEventType.TransitPeak)]
    [InlineData(30, MarketEventType.CreditCrunch)]
    [InlineData(32.5, MarketEventType.TourismBoom)]
    [InlineData(34, MarketEventType.LiquidityCrisis)]
    public void Market_DefaultDistribution_PreservesEveryBoundary(double roll, MarketEventType expected)
        => Assert.Equal(expected, Start(new()).SelectMarketEvent(roll));

    [Fact]
    public void Market_ChanceWeightsDurationAndExpiry_AreUsedByRealTimer()
    {
        var engine = Start();
        foreach (var rule in engine.State.Config.MarketEventRules.Values) rule.Weight = 0;
        Assert.Null(engine.SelectMarketEvent(0));
        engine.State.Config.GetMarketEventRule(MarketEventType.TourismBoom).Weight = 4;
        Assert.Equal(MarketEventType.TourismBoom, engine.SelectMarketEvent(79.99));
        Assert.Null(engine.SelectMarketEvent(80));
        engine.State.Config.MarketEventChancePercent = 100;
        engine.State.MarketSecondsUntilNextCheck = 1;
        Assert.True(engine.TickMarketEvents(1));
        Assert.Equal(MarketEventType.TourismBoom, engine.State.ActiveMarketEvent!.Type);
        Assert.Equal(321, engine.State.ActiveMarketEvent.SecondsRemaining);
        engine.TickMarketEvents(321);
        Assert.Null(engine.State.ActiveMarketEvent);
        Assert.Equal(engine.State.Config.MarketCheckIntervalSeconds, engine.State.MarketSecondsUntilNextCheck);
        engine.State.Config.MarketEventChancePercent = 0;
        engine.TickMarketEvents(1000);
        Assert.Null(engine.State.ActiveMarketEvent);
        engine.State.Config.EnableMarketEvents = false;
        Assert.False(engine.TickMarketEvents(1000));
    }

    [Fact]
    public void Config_LegacySparseRulesPresetResetAndSaveLoad_PreserveDefaultsAndIsolation()
    {
        var custom = CustomRules();
        var engine = Start(custom);
        var loaded = MonopolyEngine.LoadFromJson(engine.SerializeState())!;
        Assert.Equal(JsonSerializer.Serialize(custom), JsonSerializer.Serialize(loaded.State.Config));
        var legacy = JsonSerializer.Deserialize<GameConfig>("{}")!;
        Assert.Equal(JsonSerializer.Serialize(new GameConfig()), JsonSerializer.Serialize(legacy));
        var sparse = JsonSerializer.Deserialize<GameConfig>("{\"MarketEventRules\":{\"TourismBoom\":null}}")!;
        Assert.Equal(120, sparse.GetMarketEventRule(MarketEventType.TourismBoom).DurationSeconds);
        Assert.Equal(6, sparse.GetMarketEventRule(MarketEventType.ConstructionStimulus).Weight);
        var nullRules = JsonSerializer.Deserialize<GameConfig>("{\"MarketEventRules\":null}")!;
        Assert.Equal(9, nullRules.MarketEventRules.Count);
        foreach (var preset in new[] { "pro", "classic", "blitz" })
        {
            var reset = GameRulePresets.Create(preset);
            Assert.Equal(15, reset.InsuranceFirstMinutePercent);
            Assert.Equal(5, reset.InsuranceAdditionalMinuteStepPercent);
            Assert.Equal(50, reset.InsuranceQuantitySurchargePercent);
            Assert.Equal(5, reset.InsuranceMaxMinutes);
            Assert.Equal(25, reset.ShareStakePercent);
            Assert.Equal(40, reset.ShareBuyPricePercent);
            Assert.Equal(35, reset.ShareCreditCrunchPricePercent);
            Assert.Equal(50, reset.ShareBuybackPricePercent);
            Assert.Equal(100, reset.RentMultiplierPercent);
            Assert.Equal(100, reset.TaxMultiplierPercent);
            Assert.Equal(50, reset.LoanCollateralPercent);
            Assert.Equal(35, reset.MarketEventChancePercent);
            reset.GetMarketEventRule(MarketEventType.TourismBoom).Weight = 99;
            Assert.Equal(1.5, GameRulePresets.Create(preset).GetMarketEventRule(MarketEventType.TourismBoom).Weight);
        }
    }

    [Fact]
    public void Config_NormalizesInvalidValuesAndNonFiniteWeights()
    {
        var config = new GameConfig { InsuranceMaxMinutes = int.MaxValue, InsuranceFirstMinutePercent = 0, ShareStakePercent = 101, RentMultiplierPercent = -1, TaxMultiplierPercent = 999, LoanCollateralPercent = -1, MarketEventChancePercent = 101 };
        Assert.Equal(5, config.InsuranceMaxMinutes);
        Assert.Equal(1, config.InsuranceFirstMinutePercent);
        Assert.Equal(100, config.ShareStakePercent);
        Assert.Equal(0, config.RentMultiplierPercent);
        Assert.Equal(300, config.TaxMultiplierPercent);
        Assert.Equal(0, config.LoanCollateralPercent);
        Assert.Equal(100, config.MarketEventChancePercent);
        var rule = new MarketEventRule { Weight = double.NaN, DurationSeconds = -1 };
        Assert.Equal(0, rule.Weight);
        Assert.Equal(1, rule.DurationSeconds);
    }
}
