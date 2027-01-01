using MonopolyVN.Core.Engine;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Core.AI;

/// <summary>
/// Difficulty-aware heuristic Bot AI (Easy / Medium / Hard) covering banking, progressive loan rates,
/// 6 Tier-5 buildings, 25% rival property shares, land insurance, 9 macro market events,
/// and monopoly-aware trade/auction valuation.
/// </summary>
public static class BotAiPlayer
{
    public static string GetDifficultyLabel(BotDifficulty difficulty) => difficulty switch
    {
        BotDifficulty.Easy => "Dễ",
        BotDifficulty.Hard => "Khó",
        _ => "TB"
    };

    public static bool ShouldActNow(GameState state)
    {
        if (state.Phase == TurnPhase.GameOver) return false;
        if (state.Phase == TurnPhase.InAuction && state.Auction?.CurrentBidderId is { } bidderId)
            return state.Players.FirstOrDefault(p => p.Id == bidderId)?.IsBot == true;
        if (state.PendingTrade is { } trade)
            return state.Players.FirstOrDefault(p => p.Id == trade.ToPlayerId)?.IsBot == true;
        if (state.PendingLoanRequest is { } loan)
            return state.Players.FirstOrDefault(p => p.Id == loan.LenderId)?.IsBot == true;
        return state.CurrentPlayer.IsBot;
    }

    public static void PerformStep(MonopolyEngine engine)
    {
        var state = engine.State;
        if (state.Phase == TurnPhase.GameOver) return;

        // Respond to incoming P2P loan request
        if (state.PendingLoanRequest is { } loanReq)
        {
            var lender = engine.GetPlayer(loanReq.LenderId);
            if (lender is { IsBot: true })
            {
                var minRate = lender.BotDifficulty switch { BotDifficulty.Easy => 5, BotDifficulty.Hard => 12, _ => 8 };
                var minReserve = lender.BotDifficulty switch { BotDifficulty.Easy => 1_000, BotDifficulty.Hard => 3_500, _ => 2_000 };
                if (lender.Money >= loanReq.Principal + minReserve && loanReq.InterestRatePercent >= minRate)
                    engine.AcceptPlayerLoan();
                else
                    engine.RejectPlayerLoan();
                return;
            }
        }

        // Respond to incoming trade offer first
        if (state.PendingTrade is { } trade)
        {
            var recipient = engine.GetPlayer(trade.ToPlayerId);
            if (recipient is { IsBot: true })
            {
                if (EvaluateTrade(engine, recipient, trade)) engine.AcceptTrade();
                else engine.RejectTrade();
                return;
            }
        }

        if (state.Phase == TurnPhase.InAuction && state.Auction?.CurrentBidderId is { } bidderId)
        {
            var bidder = engine.GetPlayer(bidderId);
            if (bidder is null || !bidder.IsBot) return;
            HandleAuctionBid(engine, bidder);
            return;
        }

        var player = state.CurrentPlayer;
        if (!player.IsBot) return;

        switch (state.Phase)
        {
            case TurnPhase.WaitingForRoll:
                if (player.InJail && player.GetOutOfJailCards.Count > 0)
                    engine.UseGetOutOfJailCard(player.Id);
                engine.RollBothDice();
                break;

            case TurnPhase.WaitingForSecondDie:
                engine.RollSecondDie();
                break;

            case TurnPhase.AwaitingBuyDecision:
                HandleBuyDecision(engine, player);
                break;

            case TurnPhase.AwaitingCardAck:
                engine.AcknowledgeDrawnCard();
                break;

            case TurnPhase.ResolvingDebt:
                if (!TryRaiseCash(engine, player, state.Config.EnableDebtRecovery ? state.Config.DebtLimit : 0))
                    engine.DeclareBankruptcy(player.Id);
                break;

            case TurnPhase.TurnEndReady:
                if (player.IsInDebt)
                {
                    TryRaiseCash(engine, player, 0);
                }
                else
                {
                    TryManageBanking(engine, player);
                    TryBuildAndUnmortgage(engine, player);
                    TryManageShares(engine, player);
                    TryManageLandInsurance(engine, player);
                }
                engine.EndTurn();
                break;
        }
    }

    private static void HandleAuctionBid(MonopolyEngine engine, PlayerState bidder)
    {
        var state = engine.State;
        var tile = state.Tiles[state.Auction!.TileIndex];
        var ownsSameGroup = tile.ColorGroupId is not null && state.Tiles
            .Any(t => t.ColorGroupId == tile.ColorGroupId && state.Properties[t.Index].OwnerId == bidder.Id);
        var completesMonopoly = WouldCompleteGroup(state, bidder.Id, tile.Index);
        var blocksRivalMonopoly = bidder.BotDifficulty == BotDifficulty.Hard && state.Players
            .Any(p => p.Id != bidder.Id && !p.IsBankrupt && WouldCompleteGroup(state, p.Id, tile.Index));

        var factor = bidder.BotDifficulty switch
        {
            BotDifficulty.Easy => ownsSameGroup ? 0.95 : 0.70,
            BotDifficulty.Hard => completesMonopoly ? 1.45 : blocksRivalMonopoly ? 1.30 : ownsSameGroup ? 1.20 : 0.92,
            _ => ownsSameGroup ? 1.15 : 0.85
        };

        var reserve = bidder.BotDifficulty == BotDifficulty.Easy ? 600 : bidder.BotDifficulty == BotDifficulty.Hard ? 150 : 250;
        var maxWilling = Math.Min(bidder.Money - reserve, (int)(tile.Price * factor));
        var nextBid = state.Auction.HighestBidderId is null ? 100 : state.Auction.HighestBid + 100;

        if (!bidder.IsInDebt && nextBid <= maxWilling && engine.PlaceAuctionBid(bidder.Id, nextBid))
            return;
        engine.PassAuction(bidder.Id);
    }

    private static void HandleBuyDecision(MonopolyEngine engine, PlayerState player)
    {
        var state = engine.State;
        var tile = state.Tiles[state.PendingBuyTileIndex];
        var reserve = player.BotDifficulty switch
        {
            BotDifficulty.Easy => state.RoundNumber < 8 ? 1_200 : 1_800,
            BotDifficulty.Hard => WouldCompleteGroup(state, player.Id, tile.Index) ? 0 : (state.RoundNumber < 6 ? 150 : 350),
            _ => state.RoundNumber < 8 ? 350 : 600
        };

        var canAfford = !player.IsInDebt && player.Money - tile.Price >= reserve;
        // Hard bot may borrow or withdraw savings to grab a crucial monopoly tile
        if (!canAfford && player.BotDifficulty == BotDifficulty.Hard && !player.IsInDebt
            && (WouldCompleteGroup(state, player.Id, tile.Index) || tile.Type == TileType.Transport))
        {
            TryRaiseCash(engine, player, tile.Price + 100, allowAssetLiquidation: false);
            canAfford = player.Money >= tile.Price;
        }

        if (canAfford)
            engine.BuyPendingProperty();
        else if (state.Config.EnableAuction)
            engine.DeclinePendingProperty();
        else
            engine.SkipPendingProperty();
    }

    private static bool TryRaiseCash(MonopolyEngine engine, PlayerState player, int targetMoney, bool allowAssetLiquidation = true)
    {
        var safetyGuard = 0;
        while (player.Money < targetMoney && safetyGuard++ < 30)
        {
            // 1. Withdraw bank savings first (no penalty)
            if (engine.State.Config.EnableBanking && player.BankDeposit > 0)
            {
                var need = Math.Min(player.BankDeposit, targetMoney - player.Money);
                if (need > 0 && engine.WithdrawFromBank(player.Id, need))
                    continue;
            }

            // 2. Borrow from Bank when eligible (cheaper than selling houses on Medium/Hard)
            if (engine.State.Config.EnableBanking && player.BotDifficulty != BotDifficulty.Easy)
            {
                var room = engine.GetRemainingLoanRoom(player.Id);
                if (room > 0)
                {
                    var borrow = Math.Min(room, Math.Max(100, targetMoney - player.Money));
                    if (engine.TakeBankLoan(player.Id, borrow))
                        continue;
                }
            }

            if (!allowAssetLiquidation)
                return player.Money >= targetMoney;

            // 3. Sell Get Out of Jail Free card
            if (player.GetOutOfJailCards.Count > 0)
            {
                engine.SellGetOutOfJailCard(player.Id);
                continue;
            }

            // 4. Sell houses evenly
            var sellableHouse = engine.State.Properties.Values
                .Where(p => p.OwnerId == player.Id && engine.CanSellHouse(player.Id, p.TileIndex))
                .OrderByDescending(p => engine.State.Tiles[p.TileIndex].HouseCost)
                .FirstOrDefault();
            if (sellableHouse is not null)
            {
                engine.SellHouse(player.Id, sellableHouse.TileIndex);
                continue;
            }

            // 5. Mortgage lowest-price property
            var mortgageable = engine.State.Properties.Values
                .Where(p => p.OwnerId == player.Id && engine.CanMortgage(player.Id, p.TileIndex))
                .OrderBy(p => engine.State.Tiles[p.TileIndex].Price)
                .FirstOrDefault();
            if (mortgageable is not null)
            {
                engine.MortgageProperty(player.Id, mortgageable.TileIndex);
                continue;
            }

            return false;
        }
        return player.Money >= targetMoney;
    }

    private static void TryManageBanking(MonopolyEngine engine, PlayerState player)
    {
        if (player.BotDifficulty == BotDifficulty.Easy || !engine.State.Config.EnableBanking) return;

        // Repay P2P loans first if cash is comfortable (avoids high recurring interest)
        foreach (var loan in engine.State.ActivePlayerLoans.Where(l => l.BorrowerId == player.Id).ToList())
        {
            if (player.Money >= loan.Principal + 2_000)
                engine.RepayPlayerLoan(loan.Id, loan.Principal);
        }

        // Repay bank loan to avoid progressive rate hike
        var loanReserve = player.BotDifficulty == BotDifficulty.Hard ? 1_800 : 2_500;
        if (player.BankLoan > 0 && player.Money >= loanReserve + 500)
        {
            var pay = Math.Min(player.BankLoan, player.Money - loanReserve);
            if (pay >= 500) engine.RepayBankLoan(player.Id, pay);
        }

        // Deposit idle cash after lap 1 to earn compound interest (especially during GoldenInterestRate)
        var depRate = engine.GetEffectiveDepositRatePercent();
        var cashThreshold = engine.State.ActiveMarketEvent?.Type == MarketEventType.GoldenInterestRate ? 3_500 : 6_000;
        var keepCash = player.BotDifficulty == BotDifficulty.Hard ? 3_200 : 4_200;
        if (player.LapsCompleted > 0 && player.BankLoan == 0 && depRate >= 5 && player.Money >= cashThreshold)
        {
            var deposit = ((player.Money - keepCash) / 500) * 500;
            if (deposit >= 500) engine.DepositToBank(player.Id, deposit);
        }
    }

    private static void TryBuildAndUnmortgage(MonopolyEngine engine, PlayerState player)
    {
        var state = engine.State;
        var mkt = state.ActiveMarketEvent?.Type;

        // Prefer unmortgaging during LiquidityCrisis (only 50% cost!)
        var unmortgageBuffer = mkt == MarketEventType.LiquidityCrisis ? 300 : (player.BotDifficulty == BotDifficulty.Hard ? 800 : 1_200);
        var mortgaged = state.Properties.Values
            .Where(p => p.OwnerId == player.Id && p.IsMortgaged)
            .OrderBy(p => engine.GetEffectiveUnmortgageCost(p.TileIndex))
            .FirstOrDefault();
        if (mortgaged is not null)
        {
            var cost = engine.GetEffectiveUnmortgageCost(mortgaged.TileIndex);
            if (player.Money >= cost + unmortgageBuffer)
                engine.UnmortgageProperty(player.Id, mortgaged.TileIndex);
        }

        // React to construction market events
        if (mkt == MarketEventType.MaterialInflation && player.BotDifficulty != BotDifficulty.Easy && player.Money < 8_000)
            return;

        var buildReserve = mkt == MarketEventType.ConstructionStimulus
            ? (player.BotDifficulty == BotDifficulty.Hard ? 350 : 600)
            : (player.BotDifficulty == BotDifficulty.Easy ? 1_600 : player.BotDifficulty == BotDifficulty.Hard ? 650 : 1_000);
        var maxBuilds = player.BotDifficulty == BotDifficulty.Easy ? 1 : player.BotDifficulty == BotDifficulty.Hard ? 5 : 3;

        for (var guard = 0; guard < maxBuilds; guard++)
        {
            var buildable = state.Properties.Values
                .Where(p => p.OwnerId == player.Id && engine.CanBuildHouse(player.Id, p.TileIndex))
                .OrderBy(p => p.Houses)
                .ThenByDescending(p => state.Tiles[p.TileIndex].Price)
                .FirstOrDefault();
            if (buildable is null) break;

            var cost = engine.GetEffectiveHouseCost(buildable.TileIndex);
            if (player.Money < cost + buildReserve) break;

            var tier5 = buildable.Houses == 4 ? ChooseTier5Building(engine, player, buildable.TileIndex) : Tier5BuildingType.Hotel;
            engine.BuildHouse(player.Id, buildable.TileIndex, tier5);
        }
    }

    private static Tier5BuildingType ChooseTier5Building(MonopolyEngine engine, PlayerState player, int tileIndex)
    {
        var state = engine.State;
        if (!state.Config.EnableTier5SpecialBuildings || player.BotDifficulty == BotDifficulty.Easy)
            return Tier5BuildingType.Hotel;

        var tile = state.Tiles[tileIndex];
        var groupProps = tile.ColorGroupId is not null ? engine.GetGroupProperties(tile.ColorGroupId) : [];

        // If player carries a bank loan, Headquarters reduces rate and protects the group
        if (player.BankLoan >= 1_500 && !groupProps.Any(p => p.BuildingType == Tier5BuildingType.Headquarters))
            return Tier5BuildingType.Headquarters;

        // Build one Park per 3-tile group to buff the other 2 high-rent tiles
        if (groupProps.Count >= 3 && !groupProps.Any(p => p.BuildingType == Tier5BuildingType.Park))
            return Tier5BuildingType.Park;

        // Hard bot defends against recession with Entertainment on high-value tiles
        if (player.BotDifficulty == BotDifficulty.Hard && state.ActiveMarketEvent?.Type is MarketEventType.MildRecession or MarketEventType.LiquidityCrisis)
            return Tier5BuildingType.Entertainment;

        // On early/mid cheaper groups, OfficeTower or Mall generate strong steady cashflow
        if (tile.Price < 2_200)
            return tile.Index % 2 == 0 ? Tier5BuildingType.Mall : Tier5BuildingType.OfficeTower;

        return player.BotDifficulty == BotDifficulty.Hard ? Tier5BuildingType.Entertainment : Tier5BuildingType.Hotel;
    }

    private static void TryManageShares(MonopolyEngine engine, PlayerState player)
    {
        var state = engine.State;
        if (!state.Config.EnablePropertyShares || player.BotDifficulty == BotDifficulty.Easy) return;

        // Buyback shares on own high-value properties first
        var diluted = state.Properties.Values
            .Where(p => p.OwnerId == player.Id && !string.IsNullOrEmpty(p.ShareholderPlayerId))
            .OrderByDescending(p => p.Houses)
            .ThenByDescending(p => state.Tiles[p.TileIndex].Price)
            .FirstOrDefault();
        if (diluted is not null && engine.CanBuybackPropertyShare(player.Id, diluted.TileIndex))
        {
            var backPrice = engine.GetShareBuybackPrice(diluted.TileIndex);
            if (player.Money >= backPrice + 1_200)
                engine.BuybackPropertyShare(player.Id, diluted.TileIndex);
        }

        // Hard bot actively invests in 25% stakes of high-traffic / developed rival properties
        if (player.BotDifficulty != BotDifficulty.Hard) return;
        var candidate = state.Properties.Values
            .Where(p => p.OwnerId is not null && p.OwnerId != player.Id && engine.CanBuyPropertyShare(player.Id, p.TileIndex, out _))
            .OrderByDescending(p => p.Houses)
            .ThenByDescending(p => state.Tiles[p.TileIndex].Price)
            .FirstOrDefault();
        if (candidate is not null)
        {
            var buyPrice = engine.GetShareBuyPrice(candidate.TileIndex);
            if (player.Money >= buyPrice + 2_200)
                engine.BuyPropertyShare(player.Id, candidate.TileIndex);
        }
    }

    private static void TryManageLandInsurance(MonopolyEngine engine, PlayerState player)
    {
        var state = engine.State;
        if (player.BotDifficulty != BotDifficulty.Hard) return;
        if (player.LapsCompleted <= 0 || engine.GetActiveInsuranceCount(player.Id) >= 2) return;

        // Reserve the final unowned tile that completes a color group
        var target = state.Tiles
            .Where(t => t.Type == TileType.Property && t.ColorGroupId is not null
                && state.Properties[t.Index].OwnerId is null
                && !state.Properties[t.Index].IsInsured
                && WouldCompleteGroup(state, player.Id, t.Index))
            .OrderByDescending(t => t.Price)
            .FirstOrDefault();
        if (target is null) return;

        if (engine.CanBuyOrExtendLandInsurance(player.Id, target.Index, 1, out _))
        {
            var cost = engine.GetLandInsuranceCost(target.Index, 1, player.Id);
            if (player.Money >= cost + 2_000)
                engine.BuyOrExtendLandInsurance(player.Id, target.Index, 1);
        }
    }

    private static bool EvaluateTrade(MonopolyEngine engine, PlayerState recipient, TradeOffer offer)
    {
        var state = engine.State;
        var receiveValue = offer.CashOffered
            + offer.JailCardsOffered * 500
            + offer.PropertiesOffered.Sum(i => state.Tiles[i].Price)
            + (offer.IncludesBailout ? 500 : 0);
        var giveValue = offer.CashRequested
            + offer.JailCardsRequested * 500
            + offer.PropertiesRequested.Sum(i => state.Tiles[i].Price)
            + (offer.RequestsBailout ? 500 : 0);

        if (recipient.BotDifficulty != BotDifficulty.Easy)
        {
            // Monopoly-awareness: refuse cheap trades that hand the sender a full color group
            if (offer.PropertiesRequested.Any(idx => WouldCompleteGroup(state, offer.FromPlayerId, idx)))
                giveValue += (int)Math.Round(offer.PropertiesRequested.Sum(i => state.Tiles[i].Price) * (recipient.BotDifficulty == BotDifficulty.Hard ? 0.65 : 0.35));

            // Value tiles that complete our own color group higher
            if (offer.PropertiesOffered.Any(idx => WouldCompleteGroup(state, recipient.Id, idx)))
                receiveValue += (int)Math.Round(offer.PropertiesOffered.Sum(i => state.Tiles[i].Price) * 0.35);
        }

        var threshold = recipient.BotDifficulty switch
        {
            BotDifficulty.Easy => 0.90,
            BotDifficulty.Hard => 1.25,
            _ => 1.10
        };
        return receiveValue >= giveValue * threshold;
    }

    private static bool WouldCompleteGroup(GameState state, string playerId, int targetTileIndex)
    {
        var tile = state.Tiles[targetTileIndex];
        if (tile.ColorGroupId is null) return false;
        var groupTiles = state.Tiles.Where(t => t.ColorGroupId == tile.ColorGroupId).ToList();
        return groupTiles.Count > 1 && groupTiles.All(t => t.Index == targetTileIndex || state.Properties[t.Index].OwnerId == playerId);
    }
}
