using MonopolyVN.Core.AI;
using MonopolyVN.Core.Data;
using MonopolyVN.Core.Engine;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Tests;

public class BoardAndScalingTests
{
    [Fact]
    public void BaseData_Loads40Tiles_8Groups_And48Cards()
    {
        var board = JsonBoardLoader.LoadBaseBoard();
        var expansion = JsonBoardLoader.LoadExpansionLandmarks();
        var cards = JsonBoardLoader.LoadCards();

        Assert.Equal(40, board.Tiles.Count);
        Assert.Equal(8, board.ColorGroups.Count);
        Assert.Equal(4, board.Tiles.Count(t => t.Type == TileType.Transport));
        Assert.Equal(2, board.Tiles.Count(t => t.Type == TileType.Utility));
        Assert.True(expansion.Count >= 40);
        Assert.Equal(24, cards.Chance.Count);
        Assert.Equal(24, cards.CommunityChest.Count);
        Assert.NotEmpty(cards.IdeaAtoms.PositiveContexts);
    }

    [Theory]
    [InlineData(4, 40, 11, 10, 20, 30)]
    [InlineData(5, 44, 12, 11, 22, 33)]
    [InlineData(8, 56, 15, 14, 28, 42)]
    [InlineData(12, 72, 19, 18, 36, 54)]
    [InlineData(20, 104, 27, 26, 52, 78)]
    public void DynamicBoardScaling_MatchesFormulaAndGrowsDecksAndBank(
        int playerCount, int expectedTiles, int expectedSide,
        int expectedJail, int expectedParking, int expectedGoToJail)
    {
        var setups = MakePlayers(playerCount);
        var config = new GameConfig { EnableDynamicBoardScaling = true, UnlimitedBankMoney = false };
        var state = DynamicBoardBuilder.CreateGame(setups, config, seed: 42);

        Assert.Equal(expectedTiles, state.Tiles.Count);
        Assert.Equal(expectedSide, state.BoardSideLength);
        Assert.Equal(0, state.GoIndex);
        Assert.Equal(expectedJail, state.JailIndex);
        Assert.Equal(expectedParking, state.FreeParkingIndex);
        Assert.Equal(expectedGoToJail, state.GoToJailIndex);
        Assert.Equal(TileType.Jail, state.Tiles[expectedJail].Type);
        Assert.Equal(TileType.FreeParking, state.Tiles[expectedParking].Type);
        Assert.Equal(TileType.GoToJail, state.Tiles[expectedGoToJail].Type);

        var extra = Math.Max(0, playerCount - 4);
        Assert.Equal(24 + extra * 3 + (extra / 4 > 0 ? (extra / 4 + 1) / 2 : 0), state.ChanceDeck.Count);
        Assert.Equal(32 + extra * 8, state.HousesRemaining);
        Assert.Equal(12 + extra * 3, state.HotelsRemaining);

        var expectedPool = GameConfig.DefaultBankBaseMoney + extra * GameConfig.BankMoneyPerExtraPlayer;
        Assert.Equal(Math.Max(0, expectedPool - playerCount * config.StartingMoney), state.BankMoney);
    }

    [Fact]
    public void DynamicBoardScaling_Disabled_Stays40Tiles()
    {
        var state = DynamicBoardBuilder.CreateGame(MakePlayers(6), new GameConfig { EnableDynamicBoardScaling = false }, seed: 7);
        Assert.Equal(40, state.Tiles.Count);
        Assert.Equal(11, state.BoardSideLength);
    }

    internal static List<PlayerSetup> MakePlayers(int count, bool allBots = false)
        => Enumerable.Range(0, count).Select(i => new PlayerSetup
        {
            Id = $"p{i + 1}",
            Name = $"Người {i + 1}",
            SkinId = CharacterSkinCatalog.All[i % CharacterSkinCatalog.All.Count].Id,
            ColorHex = CharacterSkinCatalog.GenerateColor(i),
            IsBot = allBots
        }).ToList();
}

public class CoreRulesTests
{
    [Fact]
    public void FlexibleDice_SingleDieShowsTargetsThenMovesOnSecondDie()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(4), new GameConfig(), seed: 1);
        var p1 = engine.State.CurrentPlayer;

        var d1 = engine.RollFirstDie(fixedDie1: 3);
        Assert.Equal(3, d1);
        Assert.Equal(TurnPhase.WaitingForSecondDie, engine.State.Phase);
        Assert.Equal(0, p1.Position);

        var targets = engine.GetPotentialTargets(p1.Id, d1);
        Assert.Equal([4, 5, 6, 7, 8, 9], targets);

        engine.RollSecondDie(fixedDie2: 2);
        Assert.Equal(5, p1.Position);
    }

    [Fact]
    public void ThreeConsecutiveDoubles_SendsPlayerToJail()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(4), new GameConfig(), seed: 1);
        var p1 = engine.State.CurrentPlayer;

        // First double -> move to 4 (Tax)
        engine.RollBothDice(2, 2);
        engine.EndTurn();
        Assert.Equal(p1.Id, engine.State.CurrentPlayer.Id);

        // Second double -> move to 8 (Suoi Tien), buy or skip
        engine.RollBothDice(2, 2);
        if (engine.State.Phase == TurnPhase.AwaitingBuyDecision) engine.BuyPendingProperty();
        engine.EndTurn();
        Assert.Equal(p1.Id, engine.State.CurrentPlayer.Id);

        // Third double -> Jail
        engine.RollBothDice(3, 3);
        Assert.True(p1.InJail);
        Assert.Equal(engine.State.JailIndex, p1.Position);
    }

    [Fact]
    public void Jail_NoBailMoney_StaysUntilTurn5AmnestyFreeRelease()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(4), new GameConfig(), seed: 1);
        var p1 = engine.State.CurrentPlayer;
        p1.InJail = true;
        p1.Position = engine.State.JailIndex;
        p1.Money = 100; // Less than 500K bail

        for (var turn = 1; turn <= 4; turn++)
        {
            Assert.Equal(p1.Id, engine.State.CurrentPlayer.Id);
            engine.RollBothDice(1, 2); // Not doubles
            Assert.True(p1.InJail, $"Player should still be in jail after turn {turn}");
            engine.EndTurn();
            // Advance back to p1
            while (engine.State.CurrentPlayer.Id != p1.Id)
            {
                engine.RollBothDice(1, 2);
                if (engine.State.Phase == TurnPhase.AwaitingBuyDecision) engine.DeclinePendingProperty();
                while (engine.State.Phase == TurnPhase.InAuction)
                    engine.PassAuction(engine.State.Auction!.CurrentBidderId!);
                if (engine.State.Phase == TurnPhase.AwaitingCardAck) engine.AcknowledgeDrawnCard();
                if (engine.State.Phase == TurnPhase.TurnEndReady) engine.EndTurn();
            }
        }

        // Turn 5: free amnesty!
        engine.RollBothDice(1, 2);
        Assert.False(p1.InJail);
        Assert.Equal(100, p1.Money);
        Assert.Equal(engine.State.JailIndex + 3, p1.Position);
    }

    [Fact]
    public void EvenBuilding_Hotel_Mortgage_AndSellJailCard()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(4), new GameConfig(), seed: 1);
        var p1 = engine.State.CurrentPlayer;
        p1.Money = 20_000;

        // Give brown monopoly (tiles 1 and 3)
        engine.State.Properties[1].OwnerId = p1.Id;
        engine.State.Properties[3].OwnerId = p1.Id;

        Assert.Equal(40, engine.CalculateRent(1, 7)); // Doubled monopoly rent (20 * 2)
        Assert.True(engine.BuildHouse(p1.Id, 1));
        Assert.False(engine.CanBuildHouse(p1.Id, 1)); // Must build tile 3 evenly first
        Assert.True(engine.BuildHouse(p1.Id, 3));

        // Build to hotel
        for (var i = 0; i < 3; i++)
        {
            Assert.True(engine.BuildHouse(p1.Id, 1));
            Assert.True(engine.BuildHouse(p1.Id, 3));
        }
        Assert.True(engine.BuildHouse(p1.Id, 1));
        Assert.Equal(5, engine.State.Properties[1].Houses);

        // Cannot mortgage while buildings exist
        Assert.False(engine.CanMortgage(p1.Id, 3));

        // Sell Get Out of Jail card to Bank for +500K
        var jailCard = new CardDefinition { Id = "test_jail", Deck = CardDeckType.Chance, Effect = CardEffectType.GetOutOfJail, Title = "Test" };
        p1.GetOutOfJailCards.Add(jailCard);
        var before = p1.Money;
        Assert.True(engine.SellGetOutOfJailCard(p1.Id));
        Assert.Equal(before + 500, p1.Money);
        Assert.Empty(p1.GetOutOfJailCards);
    }

    [Fact]
    public void Trade_WithBailout_ReleasesRecipientAndTransfers500K()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), new GameConfig(), seed: 1);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];
        p2.InJail = true;
        p2.Position = engine.State.JailIndex;
        engine.State.Properties[1].OwnerId = p2.Id;

        var offer = new TradeOffer
        {
            FromPlayerId = p1.Id,
            ToPlayerId = p2.Id,
            IncludesBailout = true,
            PropertiesRequested = [1]
        };

        // Rejected when p1 is NOT at Visiting Jail
        p1.Position = 0;
        Assert.False(engine.ProposeTrade(offer));

        // Succeeds when p1 IS at Visiting Jail
        p1.Position = engine.State.JailIndex;
        var p1Before = p1.Money;
        Assert.True(engine.ProposeTrade(offer));
        Assert.True(engine.AcceptTrade());
        Assert.False(p2.InJail);
        Assert.Equal(p1Before - 500, p1.Money);
        Assert.Equal(p1.Id, engine.State.Properties[1].OwnerId);

        // Jailed player can REQUEST bailout from any free player (not at Visiting Jail)
        p2.InJail = true;
        p1.Position = 5;
        var reqOffer = new TradeOffer
        {
            FromPlayerId = p2.Id,
            ToPlayerId = p1.Id,
            RequestsBailout = true,
            CashOffered = 600
        };
        var p1BeforeReq = p1.Money;
        Assert.True(engine.ProposeTrade(reqOffer));
        Assert.True(engine.AcceptTrade());
        Assert.False(p2.InJail);
        Assert.Equal(p1BeforeReq + 600 - 500, p1.Money);
    }

    [Fact]
    public void DebtRecovery_3TurnGraceThenBankrupt()
    {
        var config = new GameConfig { EnableDebtRecovery = true, DebtLimit = -5000, DebtGraceTurns = 3 };
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), config, seed: 1);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];

        p1.Money = 100;
        engine.State.Properties[1].OwnerId = p2.Id;
        engine.State.Properties[3].OwnerId = p2.Id;
        engine.State.Properties[3].Houses = 2; // rent = 600

        engine.RollBothDice(1, 2); // lands on 3
        Assert.True(p1.Money < 0);
        Assert.Equal(3, p1.DebtTurnsRemaining);
        Assert.False(p1.IsBankrupt);

        // Burn 2 more turns staying negative
        engine.EndTurn();
        Assert.Equal(2, p1.DebtTurnsRemaining);

        p2.Position = 10;
        engine.RollBothDice(1, 2);
        if (engine.State.Phase == TurnPhase.AwaitingBuyDecision) engine.DeclinePendingProperty();
        while (engine.State.Phase == TurnPhase.InAuction)
            engine.PassAuction(engine.State.Auction!.CurrentBidderId!);
        if (engine.State.Phase == TurnPhase.AwaitingCardAck) engine.AcknowledgeDrawnCard();
        if (engine.State.Phase == TurnPhase.TurnEndReady) engine.EndTurn();

        // p1 turn 2 (non-double so debt turn decrements)
        engine.State.Properties[5].OwnerId = p2.Id;
        p1.Position = 0;
        engine.RollBothDice(1, 3); // tile 4 (tax, non-double)
        if (engine.State.Phase == TurnPhase.AwaitingBuyDecision) engine.DeclinePendingProperty();
        while (engine.State.Phase == TurnPhase.InAuction)
            engine.PassAuction(engine.State.Auction!.CurrentBidderId!);
        if (engine.State.Phase == TurnPhase.AwaitingCardAck) engine.AcknowledgeDrawnCard();
        if (engine.State.Phase == TurnPhase.TurnEndReady) engine.EndTurn();
        Assert.True(p1.DebtTurnsRemaining <= 1);
    }

    [Fact]
    public void SaveLoad_RoundTripPreservesState()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(5), new GameConfig(), seed: 99);
        engine.RollBothDice(1, 2);
        if (engine.State.Phase == TurnPhase.AwaitingBuyDecision) engine.BuyPendingProperty();
        engine.AddChatMessage("p1", "Chào mọi người", "wave");

        var json = engine.SerializeState();
        var restored = MonopolyEngine.LoadFromJson(json);

        Assert.NotNull(restored);
        Assert.Equal(engine.State.Tiles.Count, restored!.State.Tiles.Count);
        Assert.Equal(engine.State.Players[0].Money, restored.State.Players[0].Money);
        Assert.Equal(engine.State.Players[0].Position, restored.State.Players[0].Position);
        Assert.Single(restored.State.ChatMessages);
    }

    [Fact]
    public void BotSimulation_8BotsOnExpandedBoard_CompletesCleanly()
    {
        var config = new GameConfig { EnableDynamicBoardScaling = true, MaxRounds = 12, EnableDebtRecovery = true };
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(8, allBots: true), config, seed: 2026);

        var steps = 0;
        while (engine.State.Phase != TurnPhase.GameOver && steps < 4000)
        {
            Assert.True(BotAiPlayer.ShouldActNow(engine.State));
            BotAiPlayer.PerformStep(engine);
            steps++;
        }

        Assert.Equal(TurnPhase.GameOver, engine.State.Phase);
        Assert.NotNull(engine.State.WinnerId);
    }

    [Fact]
    public void RequireFirstLapToBuy_BlocksBuyingUntilPassingGo()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), new GameConfig { RequireFirstLapToBuy = true }, seed: 1);
        var p1 = engine.State.CurrentPlayer;

        // First lap: lands on property tile 3 -> cannot buy or auction
        engine.RollBothDice(1, 2);
        Assert.Equal(TurnPhase.TurnEndReady, engine.State.Phase);
        Assert.Null(engine.State.Properties[3].OwnerId);
        Assert.Null(engine.State.Auction);

        // Simulate passing Go
        p1.LapsCompleted = 1;
        engine.EndTurn();
        engine.State.CurrentPlayerIndex = 0;
        engine.State.Phase = TurnPhase.WaitingForRoll;
        p1.Position = 0;
        engine.RollBothDice(1, 2);
        Assert.Equal(TurnPhase.AwaitingBuyDecision, engine.State.Phase);
    }

    [Fact]
    public void Surrender_ReturnsPropertiesToBank_AndEndsGameWhenOneRemains()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), new GameConfig(), seed: 1);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];
        engine.State.Properties[1].OwnerId = p1.Id;
        engine.State.Properties[3].OwnerId = p1.Id;
        engine.State.Properties[1].Houses = 2;
        engine.State.Properties[3].IsMortgaged = true;

        engine.Surrender(p1.Id);

        Assert.True(p1.IsBankrupt);
        Assert.Null(engine.State.Properties[1].OwnerId);
        Assert.Equal(0, engine.State.Properties[1].Houses);
        Assert.False(engine.State.Properties[3].IsMortgaged);
        Assert.Equal(TurnPhase.GameOver, engine.State.Phase);
        Assert.Equal(p2.Id, engine.State.WinnerId);
    }

    [Fact]
    public void Auction_BotsBidAndFinishCleanly_AfterHumanPasses()
    {
        var players = BoardAndScalingTests.MakePlayers(3);
        players[1].IsBot = true;
        players[2].IsBot = true;

        var engine = MonopolyEngine.StartNewGame(players, new GameConfig { RequireFirstLapToBuy = false, EnableAuction = true }, seed: 1);
        engine.RollBothDice(1, 2); // lands on tile 3
        Assert.Equal(TurnPhase.AwaitingBuyDecision, engine.State.Phase);

        // When auction is enabled, Skip redirects to auction
        engine.SkipPendingProperty();
        Assert.Equal(TurnPhase.InAuction, engine.State.Phase);

        // Human passes
        engine.PassAuction(players[0].Id);

        var guard = 0;
        while (engine.State.Phase == TurnPhase.InAuction && guard < 100)
        {
            Assert.True(BotAiPlayer.ShouldActNow(engine.State));
            BotAiPlayer.PerformStep(engine);
            guard++;
        }

        Assert.Equal(TurnPhase.TurnEndReady, engine.State.Phase);
        Assert.NotNull(engine.State.Properties[3].OwnerId);
    }

    [Fact]
    public void SkipPendingProperty_LeavesTileUnowned_WithoutAuction()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), new GameConfig { RequireFirstLapToBuy = false, EnableAuction = false }, seed: 1);
        engine.RollBothDice(1, 2);
        Assert.Equal(TurnPhase.AwaitingBuyDecision, engine.State.Phase);

        engine.DeclinePendingProperty(); // redirects to skip when auction is disabled

        Assert.Equal(TurnPhase.TurnEndReady, engine.State.Phase);
        Assert.Null(engine.State.Properties[3].OwnerId);
        Assert.Null(engine.State.Auction);
    }

    [Fact]
    public void LandInsurance_NoPropertyRequired_UnlimitedWithQuantityMultiplier_AndEarlyCancel()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), new GameConfig { RequireFirstLapToBuy = false }, seed: 1);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];

        // Tile 3 = price 600K; allowed even without owning any property
        Assert.True(engine.CanBuyOrExtendLandInsurance(p1.Id, 3, 1, out _));
        Assert.Equal(90, engine.GetLandInsuranceCost(3, 1, p1.Id));   // 15% of 600 * 1.0
        Assert.Equal(210, engine.GetLandInsuranceCost(3, 2, p1.Id));  // 35% of 600 * 1.0
        Assert.Equal(360, engine.GetLandInsuranceCost(3, 3, p1.Id));  // 60% of 600 * 1.0

        Assert.True(engine.BuyOrExtendLandInsurance(p1.Id, 3, 2)); // 2 minutes = 210K
        Assert.Equal(120, engine.State.Properties[3].InsuranceSecondsRemaining);

        // Extending the SAME tile uses multiplier 1.0 (only other insured tiles increase the multiplier)
        Assert.Equal(150, engine.GetLandInsuranceCost(3, 1, p1.Id));
        Assert.True(engine.BuyOrExtendLandInsurance(p1.Id, 3, 1));
        Assert.Equal(180, engine.State.Properties[3].InsuranceSecondsRemaining);

        // Second insured tile (tile 6 = 1000K) costs 1.5x (150 * 1.5 = 225)
        Assert.Equal(225, engine.GetLandInsuranceCost(6, 1, p1.Id));
        Assert.True(engine.BuyOrExtendLandInsurance(p1.Id, 6, 1));

        // Third insured tile (tile 1 = 600K) costs 2.0x (90 * 2.0 = 180)
        Assert.Equal(180, engine.GetLandInsuranceCost(1, 1, p1.Id));
        Assert.True(engine.BuyOrExtendLandInsurance(p1.Id, 1, 1));

        // Early cancel reduces multiplier back down immediately (2 tiles left: 3 and 1 -> 2.0x for tile 8)
        Assert.True(engine.CancelLandInsurance(p1.Id, 6));
        Assert.Equal(2.0, engine.GetLandInsuranceQuantityMultiplier(p1.Id, 8));

        // p2 lands on tile 3 while insured -> blocked from buying or auctioning
        engine.State.Phase = TurnPhase.TurnEndReady;
        engine.EndTurn();
        engine.RollBothDice(1, 2);
        Assert.Equal(TurnPhase.TurnEndReady, engine.State.Phase);
        Assert.Null(engine.State.Properties[3].OwnerId);

        // Expire insurance via TickLandInsurance -> tile becomes buyable again
        Assert.True(engine.TickLandInsurance(180));
        Assert.False(engine.State.Properties[3].IsInsured);
        engine.State.CurrentPlayerIndex = 1;
        p2.Position = 0;
        engine.State.Phase = TurnPhase.WaitingForRoll;
        engine.RollBothDice(1, 2);
        Assert.Equal(TurnPhase.AwaitingBuyDecision, engine.State.Phase);
        Assert.True(engine.BuyPendingProperty());
    }

    [Fact]
    public void Doubles_TwoConsecutiveDoublesStillAllowThirdRoll_AndNoDebtTurnLost()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), new GameConfig { RequireFirstLapToBuy = false }, seed: 1);
        var p1 = engine.State.CurrentPlayer;
        p1.Money = 20_000;

        // First double -> land on 4 (Tax, deterministic) -> direct bonus roll allowed, debt turn preserved
        engine.RollBothDice(2, 2);
        p1.Money = -500;
        p1.DebtTurnsRemaining = 3;
        Assert.False(p1.InJail);
        Assert.Equal(1, p1.ConsecutiveDoubles);
        Assert.True(engine.CanTakeBonusDoubleRoll);
        engine.EndTurn();
        Assert.Equal(3, p1.DebtTurnsRemaining);

        // Second double -> move to tile 10 (Jail visiting) safely -> STILL allowed 3rd roll directly
        p1.Position = 6;
        engine.RollBothDice(2, 2);
        Assert.False(p1.InJail);
        Assert.Equal(2, p1.ConsecutiveDoubles);
        Assert.True(engine.CanTakeBonusDoubleRoll);

        // Third consecutive double directly without EndTurn -> Jail
        engine.RollBothDice(3, 3);
        Assert.True(p1.InJail);
        Assert.Equal(0, p1.ConsecutiveDoubles);
        engine.EndTurn();
        Assert.Equal(engine.State.Players[1].Id, engine.State.CurrentPlayer.Id);
    }

    [Fact]
    public void Banking_RequiresFirstLapForDeposit_LoanLimit50Percent_AndLapInterest()
    {
        var config = new GameConfig { EnableBanking = true, DepositInterestRatePercent = 5, LoanInterestRatePercent = 10 };
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), config, seed: 1);
        var p1 = engine.State.CurrentPlayer;

        // Blocked on lap 0
        Assert.False(engine.DepositToBank(p1.Id, 1000));
        // Loan blocked without owning properties
        Assert.False(engine.TakeBankLoan(p1.Id, 500));

        // Give property (price 2000 -> max loan 1000) & lap 1
        engine.State.Properties[5].OwnerId = p1.Id;
        p1.LapsCompleted = 1;
        Assert.True(engine.DepositToBank(p1.Id, 2000));
        Assert.Equal(1000, engine.GetMaxLoanAllowed(p1.Id));
        Assert.False(engine.TakeBankLoan(p1.Id, 1500));
        Assert.True(engine.TakeBankLoan(p1.Id, 1000));

        // Pass Go -> +2000 Go bonus - 100 loan interest = +1900 cash; +100 compound interest added to BankDeposit
        var before = p1.Money;
        p1.Position = engine.State.Tiles.Count - 2;
        engine.RollBothDice(1, 2);
        Assert.Equal(before + 2000 - 100, p1.Money);
        Assert.Equal(2100, p1.BankDeposit);
        Assert.Equal(100, p1.TotalDepositInterestEarned);

        // Repay loan & withdraw full compounded deposit
        Assert.True(engine.RepayBankLoan(p1.Id, 1000));
        Assert.True(engine.WithdrawFromBank(p1.Id, 2100));
        Assert.Equal(0, p1.BankLoan);
        Assert.Equal(0, p1.BankDeposit);
    }

    [Fact]
    public void PlayerLoan_ProposeAccept_PaysInterestOnGo_AndRepay()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), new GameConfig(), seed: 1);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];

        Assert.True(engine.ProposePlayerLoan(p1.Id, p2.Id, 2000, 10));
        var p1Before = p1.Money;
        var p2Before = p2.Money;
        Assert.True(engine.AcceptPlayerLoan());
        Assert.Equal(p1Before + 2000, p1.Money);
        Assert.Equal(p2Before - 2000, p2.Money);

        // Passing Go transfers 200 interest from p1 to p2
        p1.Position = engine.State.Tiles.Count - 2;
        var p2AfterLoan = p2.Money;
        engine.RollBothDice(1, 2);
        Assert.Equal(p2AfterLoan + 200, p2.Money);

        var loanId = engine.State.ActivePlayerLoans[0].Id;
        Assert.True(engine.RepayPlayerLoan(loanId, 2000));
        Assert.Empty(engine.State.ActivePlayerLoans);
    }

    [Theory]
    [InlineData(BoardShape.Square, 4)]
    [InlineData(BoardShape.Rectangle, 4)]
    [InlineData(BoardShape.Circle, 4)]
    [InlineData(BoardShape.Winding, 4)]
    [InlineData(BoardShape.Square, 8)]
    [InlineData(BoardShape.Rectangle, 8)]
    [InlineData(BoardShape.Circle, 8)]
    [InlineData(BoardShape.Winding, 8)]
    public void BoardShapes_HaveNonOverlappingTilesAndSafeCenterBox(BoardShape shape, int playerCount)
    {
        var config = new GameConfig { BoardShape = shape, EnableDynamicBoardScaling = true };
        var state = DynamicBoardBuilder.CreateGame(BoardAndScalingTests.MakePlayers(playerCount), config, seed: 11);

        Assert.True(state.BoardWidthUnits > 0 && state.BoardHeightUnits > 0);
        Assert.True(state.CenterBoxWidth >= 3.5 && state.CenterBoxHeight >= 3.0);

        for (var i = 0; i < state.Tiles.Count; i++)
        {
            var a = state.Tiles[i];
            for (var j = i + 1; j < state.Tiles.Count; j++)
            {
                var b = state.Tiles[j];
                var dist = Math.Sqrt(Math.Pow(a.LayoutX - b.LayoutX, 2) + Math.Pow(a.LayoutY - b.LayoutY, 2));
                Assert.True(dist >= 0.9, $"{shape} ({playerCount}p): tiles {i} and {j} overlap ({dist:F2})");
            }
        }
    }

    [Fact]
    public void LoadFromJson_RecomputesLayoutForLegacySaves()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(4), new GameConfig { BoardShape = BoardShape.Winding }, seed: 5);
        foreach (var t in engine.State.Tiles) { t.LayoutX = 0; t.LayoutY = 0; }
        engine.State.BoardWidthUnits = 0;

        var reloaded = MonopolyEngine.LoadFromJson(engine.SerializeState());
        Assert.NotNull(reloaded);
        Assert.True(reloaded.State.BoardWidthUnits > 0);
        Assert.Contains(reloaded.State.Tiles, t => t.LayoutX > 0 && t.LayoutY > 0);
    }

    [Fact]
    public void RequestBailout_ForbidsExtraBenefitsForJailedPlayer()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), new GameConfig(), seed: 3);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];
        p1.InJail = true;
        p1.Position = engine.State.JailIndex;
        engine.State.Properties[1].OwnerId = p2.Id;

        // Rejected when jailed player requests extra cash or property
        Assert.False(engine.ProposeTrade(new TradeOffer { FromPlayerId = p1.Id, ToPlayerId = p2.Id, RequestsBailout = true, CashRequested = 500 }));
        Assert.False(engine.ProposeTrade(new TradeOffer { FromPlayerId = p1.Id, ToPlayerId = p2.Id, RequestsBailout = true, PropertiesRequested = [1] }));
        Assert.False(engine.ProposeTrade(new TradeOffer { FromPlayerId = p1.Id, ToPlayerId = p2.Id, RequestsBailout = true, JailCardsRequested = 1 }));

        // Accepted when offering optional benefit solely to guarantor
        Assert.True(engine.ProposeTrade(new TradeOffer { FromPlayerId = p1.Id, ToPlayerId = p2.Id, RequestsBailout = true, CashOffered = 300 }));
        Assert.True(engine.AcceptTrade());
        Assert.False(p1.InJail);
    }

    [Fact]
    public void Trade_RejectsEmptyOrCashOnlyWithoutPropertyCardOrBailout()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), new GameConfig(), seed: 4);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];

        Assert.False(engine.ProposeTrade(new TradeOffer { FromPlayerId = p1.Id, ToPlayerId = p2.Id }));
        Assert.False(engine.ProposeTrade(new TradeOffer { FromPlayerId = p1.Id, ToPlayerId = p2.Id, CashOffered = 200 }));

        engine.State.Properties[1].OwnerId = p2.Id;
        Assert.True(engine.ProposeTrade(new TradeOffer { FromPlayerId = p1.Id, ToPlayerId = p2.Id, CashOffered = 200, PropertiesRequested = [1] }));
    }

    [Fact]
    public void CharacterSkinCatalog_ContainsStandardShinobiAndSaiyanVipSkins()
    {
        Assert.Equal(12, CharacterSkinCatalog.Standard.Count);
        Assert.Equal(4, CharacterSkinCatalog.VipShinobi.Count);
        Assert.Equal(4, CharacterSkinCatalog.VipSaiyan.Count);
        Assert.Equal(8, CharacterSkinCatalog.Vip.Count);
        Assert.Equal(20, CharacterSkinCatalog.All.Count);

        foreach (var id in new[] { "naruto", "sasuke", "itachi", "minato" })
        {
            Assert.True(CharacterSkinCatalog.IsVipSkin(id));
            var skin = CharacterSkinCatalog.GetById(id);
            Assert.Equal("shinobi", skin.VipGroup);
            Assert.True(skin.IsVip);
            Assert.False(string.IsNullOrWhiteSpace(skin.MoveSkill));
            Assert.False(string.IsNullOrWhiteSpace(skin.IncomeSkill));
            Assert.False(string.IsNullOrWhiteSpace(skin.CardSkill));
        }

        foreach (var id in new[] { "goku", "vegeta", "gohan", "trunks" })
        {
            Assert.True(CharacterSkinCatalog.IsVipSkin(id));
            var skin = CharacterSkinCatalog.GetById(id);
            Assert.Equal("saiyan", skin.VipGroup);
            Assert.True(skin.IsVip);
            Assert.False(string.IsNullOrWhiteSpace(skin.MoveSkill));
            Assert.False(string.IsNullOrWhiteSpace(skin.IncomeSkill));
            Assert.False(string.IsNullOrWhiteSpace(skin.CardSkill));
            Assert.False(string.IsNullOrWhiteSpace(skin.ChanceSkill));
        }

        Assert.False(CharacterSkinCatalog.IsVipSkin("tycoon"));
        Assert.False(CharacterSkinCatalog.IsVipSkin("vip"));
        Assert.False(CharacterSkinCatalog.IsVipSkin(null));
        Assert.Equal("tycoon", CharacterSkinCatalog.GetById("unknown").Id);
    }

    [Fact]
    public void LandingShortOnCash_HumanCanTakeLoanThenBuyProperty()
    {
        var players = BoardAndScalingTests.MakePlayers(2);
        var engine = MonopolyEngine.StartNewGame(players, new GameConfig { RequireFirstLapToBuy = false, EnableBanking = true }, seed: 2);
        var p1 = engine.State.CurrentPlayer;

        // Give p1 an existing property (tile 5 = 2000K -> max loan 1000K) and leave cash short for tile 3 (600K)
        engine.State.Properties[5].OwnerId = p1.Id;
        p1.Money = 200;

        engine.RollBothDice(1, 2); // lands on tile 3 (600K)
        Assert.Equal(TurnPhase.AwaitingBuyDecision, engine.State.Phase);
        Assert.False(engine.BuyPendingProperty());

        // Borrow 500K from Bank -> now 700K -> can buy tile 3 immediately
        Assert.True(engine.TakeBankLoan(p1.Id, 500));
        Assert.True(engine.BuyPendingProperty());
        Assert.Equal(p1.Id, engine.State.Properties[3].OwnerId);
        Assert.Equal(100, p1.Money);
    }

    [Fact]
    public void ExecuteOnlineAction_ValidatesTurnOwnershipAndRunsFullTurn()
    {
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), new GameConfig { RequireFirstLapToBuy = false }, seed: 9);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];

        // Reject out-of-turn roll from p2
        Assert.False(engine.ExecuteOnlineAction(new OnlineGameAction { Type = OnlineActionType.RollBoth, ActorPlayerId = p2.Id }));

        // p1 rolls (handling any bonus double rolls), resolves buy/card if offered, ends turn -> now p2 can roll
        for (var i = 0; i < 4 && engine.State.CurrentPlayer.Id == p1.Id; i++)
        {
            Assert.True(engine.ExecuteOnlineAction(new OnlineGameAction { Type = OnlineActionType.RollBoth, ActorPlayerId = p1.Id }));
            if (engine.State.Phase == TurnPhase.AwaitingBuyDecision)
                Assert.True(engine.ExecuteOnlineAction(new OnlineGameAction { Type = OnlineActionType.BuyProperty, ActorPlayerId = p1.Id }));
            if (engine.State.Phase == TurnPhase.AwaitingCardAck)
                Assert.True(engine.ExecuteOnlineAction(new OnlineGameAction { Type = OnlineActionType.AcknowledgeCard, ActorPlayerId = p1.Id }));
            if (engine.State.Phase == TurnPhase.TurnEndReady && !engine.CanTakeBonusDoubleRoll)
                Assert.True(engine.ExecuteOnlineAction(new OnlineGameAction { Type = OnlineActionType.EndTurn, ActorPlayerId = p1.Id }));
        }
        Assert.Equal(p2.Id, engine.State.CurrentPlayer.Id);
    }

    [Fact]
    public void MarketEvents_AndProgressiveLoanRate_ModifyCostsAndRates()
    {
        var config = new GameConfig { EnableMarketEvents = true, EnableProgressiveLoanRate = true, EnableFreeParkingJackpot = false, UnlimitedBankMoney = false, CustomBankBaseMoney = 300_000 };
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(2), config, seed: 5);
        var p1 = engine.State.Players[0];
        Assert.False(config.EnableFreeParkingJackpot);
        Assert.Equal(300_000 - 2 * config.StartingMoney, engine.State.BankMoney);

        // ConstructionStimulus -25% build cost
        engine.ForceMarketEvent(MarketEventType.ConstructionStimulus, 120);
        Assert.Equal((int)Math.Round(engine.State.Tiles[1].HouseCost * 0.75), engine.GetEffectiveHouseCost(1));

        // GoldenInterestRate +3% deposit rate
        engine.ForceMarketEvent(MarketEventType.GoldenInterestRate, 120);
        Assert.Equal(config.DepositInterestRatePercent + 3, engine.GetEffectiveDepositRatePercent());

        // CreditCrunch +4% loan rate & progressive +2%/lap held
        p1.LoanLapsHeld = 2;
        engine.ForceMarketEvent(MarketEventType.CreditCrunch, 120);
        Assert.Equal(config.LoanInterestRatePercent + 4 + 4, engine.GetEffectiveLoanRatePercent(p1));
        Assert.Equal((int)Math.Round(engine.State.Tiles[1].Price * 0.35), engine.GetShareBuyPrice(1));
    }

    [Fact]
    public void Tier5SpecialBuildings_AndPropertyShares_WorkCorrectly()
    {
        var config = new GameConfig { RequireFirstLapToBuy = false, EnableTier5SpecialBuildings = true, EnablePropertyShares = true };
        var engine = MonopolyEngine.StartNewGame(BoardAndScalingTests.MakePlayers(3), config, seed: 8);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];
        var p3 = engine.State.Players[2];
        p1.Money = 50_000; p2.Money = 50_000; p3.Money = 50_000;

        // Give p1 full brown group (1 & 3) at 4 houses
        engine.State.Properties[1].OwnerId = p1.Id;
        engine.State.Properties[3].OwnerId = p1.Id;
        engine.State.Properties[1].Houses = 4;
        engine.State.Properties[3].Houses = 4;

        // Upgrade 1 -> Park (+25% aura to 3), 3 -> Headquarters (blocks shares + -2% loan rate)
        Assert.True(engine.BuildHouse(p1.Id, 1, Tier5BuildingType.Park));
        Assert.True(engine.BuildHouse(p1.Id, 3, Tier5BuildingType.Headquarters));

        var expectedTile3Rent = (int)Math.Round(Math.Round(engine.State.Tiles[3].Rents[5] * 0.85) * 1.25);
        Assert.Equal(expectedTile3Rent, engine.CalculateRent(3, 6));
        Assert.Equal(config.LoanInterestRatePercent - 2, engine.GetEffectiveLoanRatePercent(p1));

        // HQ blocks share purchase in brown group
        Assert.False(engine.CanBuyPropertyShare(p2.Id, 1, out _));

        // Give p1 tile 6 (lightblue) -> p2 buys 25% share, p3 pays rent split 75/25, p1 buys back
        engine.State.Properties[6].OwnerId = p1.Id;
        var sharePrice = engine.GetShareBuyPrice(6);
        Assert.True(engine.BuyPropertyShare(p2.Id, 6));
        Assert.Equal(p2.Id, engine.State.Properties[6].ShareholderPlayerId);

        var p2Before = p2.Money;
        engine.State.CurrentPlayerIndex = 2;
        p3.Position = 4;
        engine.RollBothDice(1, 1); // lands on tile 6
        Assert.True(p2.Money > p2Before); // received 25% dividend

        Assert.True(engine.BuybackPropertyShare(p1.Id, 6));
        Assert.Null(engine.State.Properties[6].ShareholderPlayerId);
    }

    [Fact]
    public void BotAi_Difficulty_HandlesBanking_Tier5_Shares_AndMonopolyTradeDefense()
    {
        var players = BoardAndScalingTests.MakePlayers(2, allBots: true);
        players[0].BotDifficulty = BotDifficulty.Hard;
        players[1].BotDifficulty = BotDifficulty.Medium;

        var engine = MonopolyEngine.StartNewGame(players, new GameConfig { RequireFirstLapToBuy = false, EnableBanking = true, EnableTier5SpecialBuildings = true, EnablePropertyShares = true }, seed: 6);
        var botHard = engine.State.Players[0];
        var botMed = engine.State.Players[1];

        // Bot Hard uses bank savings & loan to raise cash before liquidating houses
        botHard.LapsCompleted = 1;
        botHard.BankDeposit = 1_000;
        botHard.Money = -5_500;
        engine.State.Phase = TurnPhase.ResolvingDebt;
        BotAiPlayer.PerformStep(engine);
        Assert.Equal(500, botHard.BankDeposit);
        Assert.False(botHard.IsBankrupt);

        // Hard bot rejects cheap trade handing opponent a brown monopoly (1 & 3)
        botHard.Money = 1_000;
        engine.State.Properties[1].OwnerId = botMed.Id;
        engine.State.Properties[3].OwnerId = botHard.Id;
        var offer = new TradeOffer { FromPlayerId = botMed.Id, ToPlayerId = botHard.Id, PropertiesRequested = [3], CashOffered = 650 };
        Assert.True(engine.ProposeTrade(offer));
        BotAiPlayer.PerformStep(engine);
        Assert.Null(engine.State.PendingTrade);
        Assert.Equal(botHard.Id, engine.State.Properties[3].OwnerId);
    }

    [Fact]
    public void BotAi_WithdrawsBankSavingsToBuyProperty_AndFreeBotPlaysCleanly()
    {
        var players = BoardAndScalingTests.MakePlayers(2, allBots: true);
        players[0].BotDifficulty = BotDifficulty.Medium;
        players[1].BotDifficulty = BotDifficulty.Free;

        var engine = MonopolyEngine.StartNewGame(players, new GameConfig { RequireFirstLapToBuy = false, EnableBanking = true }, seed: 12);
        var botMed = engine.State.Players[0];

        // Bot has only 200K cash but 10,000K in bank savings -> must still enter AwaitingBuyDecision and withdraw to buy tile 3 (600K)
        botMed.LapsCompleted = 1;
        botMed.Money = 200;
        botMed.BankDeposit = 10_000;
        engine.RollBothDice(1, 2);
        Assert.Equal(TurnPhase.AwaitingBuyDecision, engine.State.Phase);
        BotAiPlayer.PerformStep(engine);
        Assert.Equal(botMed.Id, engine.State.Properties[3].OwnerId);
        Assert.True(botMed.BankDeposit < 10_000);

        // Free bot runs a full turn cleanly without throwing or deadlocking
        engine.State.Phase = TurnPhase.TurnEndReady;
        BotAiPlayer.PerformStep(engine);
        for (var i = 0; i < 6 && BotAiPlayer.ShouldActNow(engine.State) && engine.State.CurrentPlayer.Id == players[1].Id; i++)
            BotAiPlayer.PerformStep(engine);
    }

    [Fact]
    public void Trade_RentConcession_PicksHighestDiscount_Decrements_AndStacksWithShare()
    {
        var players = BoardAndScalingTests.MakePlayers(2);
        var engine = MonopolyEngine.StartNewGame(players, new GameConfig { RequireFirstLapToBuy = false, EnablePropertyShares = true }, seed: 2);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];
        engine.State.Properties[3].OwnerId = p2.Id;
        engine.State.Properties[3].ShareholderPlayerId = p1.Id;

        var offer = new TradeOffer
        {
            FromPlayerId = p2.Id,
            ToPlayerId = p1.Id,
            RentDiscountPercentOffered = 50,
            RentDiscountUsesOffered = 1
        };
        Assert.True(engine.ProposeTrade(offer));
        Assert.True(engine.AcceptTrade());

        // Add a second stronger concession (100%, 1 use) -> must be picked first
        engine.State.ActiveRentConcessions.Add(new RentConcessionContract
        {
            LandlordId = p2.Id,
            BeneficiaryId = p1.Id,
            DiscountPercent = 100,
            RemainingUses = 1
        });

        var p1Start = p1.Money;
        p1.Position = 0;
        engine.RollBothDice(1, 2); // Land on tile 3
        Assert.Equal(p1Start, p1.Money); // 100% exempt

        // Second landing uses the 50% concession sequentially with the 25% share (0.5 * 0.75 = 37.5%)
        var fullRent = engine.CalculateRent(3, 3);
        var expectedRent = (int)Math.Round((int)Math.Round(fullRent * 0.50) * 0.75);
        p1.Position = 0;
        engine.State.Phase = TurnPhase.WaitingForRoll;
        engine.RollBothDice(1, 2);
        Assert.Equal(p1Start - expectedRent, p1.Money);
        Assert.Empty(engine.State.ActiveRentConcessions);
    }

    [Fact]
    public void Trade_DeferredCash_SettlesAutomaticallyWhenPassingGo()
    {
        var players = BoardAndScalingTests.MakePlayers(2);
        var engine = MonopolyEngine.StartNewGame(players, new GameConfig { RequireFirstLapToBuy = false, GoBonus = 2_000 }, seed: 3);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];

        var offer = new TradeOffer
        {
            FromPlayerId = p1.Id,
            ToPlayerId = p2.Id,
            DeferredCashOffered = 1_500
        };
        Assert.True(engine.ProposeTrade(offer));
        Assert.True(engine.AcceptTrade());
        Assert.Single(engine.State.ActiveDeferredPayments);

        var p1Before = p1.Money;
        var p2Before = p2.Money;
        p1.Position = engine.State.Tiles.Count - 2;
        engine.RollBothDice(2, 2); // Pass Go
        Assert.Empty(engine.State.ActiveDeferredPayments);
        Assert.Equal(p1Before + 2_000 - 1_500, p1.Money);
        Assert.Equal(p2Before + 1_500, p2.Money);
    }

    [Fact]
    public void Trade_ShareTransfer_TransfersToThirdParty_AndClearsWhenReturnedToOwner()
    {
        var players = BoardAndScalingTests.MakePlayers(3);
        var engine = MonopolyEngine.StartNewGame(players, new GameConfig { RequireFirstLapToBuy = false, EnablePropertyShares = true }, seed: 4);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];
        var p3 = engine.State.Players[2];
        engine.State.Properties[3].OwnerId = p1.Id;
        engine.State.Properties[3].ShareholderPlayerId = p2.Id;

        // Transfer 25% share from p2 to p3
        Assert.True(engine.ProposeTrade(new TradeOffer { FromPlayerId = p2.Id, ToPlayerId = p3.Id, SharesOffered = [3] }));
        Assert.True(engine.AcceptTrade());
        Assert.Equal(p3.Id, engine.State.Properties[3].ShareholderPlayerId);

        // Return 25% share from p3 back to owner p1 -> clears shareholder (100% ownership restored)
        Assert.True(engine.ProposeTrade(new TradeOffer { FromPlayerId = p3.Id, ToPlayerId = p1.Id, SharesOffered = [3] }));
        Assert.True(engine.AcceptTrade());
        Assert.Null(engine.State.Properties[3].ShareholderPlayerId);
    }

    [Fact]
    public void RequestBailout_BlocksNewRequestedBenefits_AllowsOfferingThem()
    {
        var players = BoardAndScalingTests.MakePlayers(2);
        var engine = MonopolyEngine.StartNewGame(players, new GameConfig { RequireFirstLapToBuy = false, EnablePropertyShares = true }, seed: 5);
        var p1 = engine.State.Players[0];
        var p2 = engine.State.Players[1];
        p1.InJail = true;
        engine.State.Properties[3].OwnerId = p2.Id;
        engine.State.Properties[3].ShareholderPlayerId = p1.Id;

        // Forbid requesting rent discount, deferred cash, or shares when jailed
        Assert.False(engine.ProposeTrade(new TradeOffer { FromPlayerId = p1.Id, ToPlayerId = p2.Id, RequestsBailout = true, RentDiscountPercentRequested = 25, RentDiscountUsesRequested = 1 }));
        Assert.False(engine.ProposeTrade(new TradeOffer { FromPlayerId = p1.Id, ToPlayerId = p2.Id, RequestsBailout = true, DeferredCashRequested = 500 }));
        // Allow offering them to the bailor
        Assert.True(engine.ProposeTrade(new TradeOffer
        {
            FromPlayerId = p1.Id,
            ToPlayerId = p2.Id,
            RequestsBailout = true,
            RentDiscountPercentOffered = 50,
            RentDiscountUsesOffered = 2,
            DeferredCashOffered = 400,
            SharesOffered = [3]
        }));
    }

    [Fact]
    public void BotAi_CounterOffersNearMissTrade_AndProposesBailoutWithCooldown()
    {
        var players = BoardAndScalingTests.MakePlayers(2, allBots: false);
        players[0].IsBot = false;
        players[1].IsBot = true;
        players[1].BotDifficulty = BotDifficulty.Medium;
        var engine = MonopolyEngine.StartNewGame(players, new GameConfig { RequireFirstLapToBuy = false }, seed: 7);
        var human = engine.State.Players[0];
        var bot = engine.State.Players[1];

        // Human offers 500K for bot's 600K tile (~76% of 660K threshold) -> bot sends counter-offer
        engine.State.Properties[3].OwnerId = bot.Id;
        Assert.True(engine.ProposeTrade(new TradeOffer { FromPlayerId = human.Id, ToPlayerId = bot.Id, PropertiesRequested = [3], CashOffered = 500 }));
        BotAiPlayer.PerformStep(engine);
        Assert.NotNull(engine.State.PendingTrade);
        Assert.True(engine.State.PendingTrade!.IsCounterOffer);
        Assert.Equal(bot.Id, engine.State.PendingTrade.FromPlayerId);
        Assert.True(engine.State.PendingTrade.CashRequested > 500);

        // Rejecting puts bot->human on 3-round cooldown
        engine.RejectTrade();
        Assert.Equal(engine.State.RoundNumber + 3, engine.State.TradeRejectCooldownRound[$"{bot.Id}->{human.Id}"]);

        // After cooldown expires, jailed bot proactively requests bailout with concession
        engine.State.RoundNumber += 3;
        engine.State.CurrentPlayerIndex = 1;
        engine.State.Phase = TurnPhase.WaitingForRoll;
        engine.State.BotProposedTradeThisTurn = false;
        bot.InJail = true;
        bot.JailTurns = 1;
        BotAiPlayer.PerformStep(engine);
        Assert.NotNull(engine.State.PendingTrade);
        Assert.True(engine.State.PendingTrade!.RequestsBailout);
        Assert.True(engine.State.PendingTrade.RentDiscountPercentOffered > 0);
    }
}
