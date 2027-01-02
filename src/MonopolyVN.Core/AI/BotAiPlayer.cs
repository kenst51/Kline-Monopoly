using MonopolyVN.Core.Engine;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Core.AI;

/// <summary>
/// Difficulty-aware heuristic Bot AI (Easy / Medium / Hard / Free).
/// Handles savings withdrawal for buying/building/auctions/cash refills, proper end-turn priority
/// (refill -> build/unmortgage -> shares -> insurance -> deposit excess), 6 Tier-5 buildings,
/// 25% rival shares, land insurance, 9 macro market events, and monopoly-aware trades.
/// </summary>
public static class BotAiPlayer
{
    public static string GetDifficultyLabel(BotDifficulty difficulty) => difficulty switch
    {
        BotDifficulty.Easy => "Dễ",
        BotDifficulty.Hard => "Khó",
        BotDifficulty.Free => "Tự do",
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
                var minRate = lender.BotDifficulty switch
                {
                    BotDifficulty.Easy => 5,
                    BotDifficulty.Hard => 12,
                    BotDifficulty.Free => Random.Shared.Next(4, 15),
                    _ => 8
                };
                var minReserve = lender.BotDifficulty switch
                {
                    BotDifficulty.Easy => 1_000,
                    BotDifficulty.Hard => 3_500,
                    BotDifficulty.Free => Random.Shared.Next(1_000, 4_000),
                    _ => 2_000
                };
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
                var (accepted, receiveVal, neededVal) = EvaluateTradeDetailed(engine, recipient, trade);
                if (accepted)
                {
                    engine.AcceptTrade();
                }
                else if (TryBuildCounterOffer(engine, recipient, trade, receiveVal, neededVal) is { } counter)
                {
                    engine.RejectTrade();
                    engine.ProposeTrade(counter);
                }
                else
                {
                    engine.RejectTrade();
                }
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
                else if (player.InJail && TryProposeBailoutRequest(engine, player))
                    return;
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
                    // Correct priority: keep liquid cash -> build/unmortgage -> shares -> insurance -> bank excess
                    TryRefillCashFromSavings(engine, player);
                    TryBuildAndUnmortgage(engine, player);
                    TryManageShares(engine, player);
                    TryManageLandInsurance(engine, player);
                    TryManageBanking(engine, player);
                    if (TryProposeStrategicTrade(engine, player))
                        return;
                }
                engine.EndTurn();
                break;
        }
    }

    private static int GetLiquidCash(GameState state, PlayerState player)
        => player.Money + (state.Config.EnableBanking ? player.BankDeposit : 0);

    private static bool EnsureCashFromSavings(MonopolyEngine engine, PlayerState player, int requiredCash)
    {
        if (player.Money >= requiredCash) return true;
        if (!engine.State.Config.EnableBanking || player.BankDeposit <= 0) return false;
        var deficit = requiredCash - player.Money;
        var rounded = (int)Math.Ceiling(deficit / 100.0) * 100;
        var withdraw = Math.Min(player.BankDeposit, Math.Max(deficit, rounded));
        return withdraw > 0 && engine.WithdrawFromBank(player.Id, withdraw) && player.Money >= requiredCash;
    }

    private static void TryRefillCashFromSavings(MonopolyEngine engine, PlayerState player)
    {
        if (!engine.State.Config.EnableBanking || player.BankDeposit <= 0) return;
        var targetCash = player.BotDifficulty switch
        {
            BotDifficulty.Easy => 2_000,
            BotDifficulty.Hard => 3_500,
            BotDifficulty.Free => Random.Shared.Next(2_000, 4_500),
            _ => 2_500
        };
        if (player.Money < targetCash)
            EnsureCashFromSavings(engine, player, targetCash);
    }

    private static void HandleAuctionBid(MonopolyEngine engine, PlayerState bidder)
    {
        var state = engine.State;
        var tile = state.Tiles[state.Auction!.TileIndex];
        var ownsSameGroup = tile.ColorGroupId is not null && state.Tiles
            .Any(t => t.ColorGroupId == tile.ColorGroupId && state.Properties[t.Index].OwnerId == bidder.Id);
        var completesMonopoly = WouldCompleteGroup(state, bidder.Id, tile.Index);
        var blocksRivalMonopoly = bidder.BotDifficulty is BotDifficulty.Hard or BotDifficulty.Free && state.Players
            .Any(p => p.Id != bidder.Id && !p.IsBankrupt && WouldCompleteGroup(state, p.Id, tile.Index));

        var factor = bidder.BotDifficulty switch
        {
            BotDifficulty.Easy => ownsSameGroup ? 0.95 : 0.70,
            BotDifficulty.Hard => completesMonopoly ? 1.45 : blocksRivalMonopoly ? 1.30 : ownsSameGroup ? 1.20 : 0.92,
            BotDifficulty.Free => 0.75 + Random.Shared.NextDouble() * 0.60,
            _ => ownsSameGroup ? 1.15 : 0.85
        };

        var reserve = bidder.BotDifficulty == BotDifficulty.Easy ? 600 : bidder.BotDifficulty == BotDifficulty.Hard ? 150 : 250;
        var maxWilling = Math.Min(GetLiquidCash(state, bidder) - reserve, (int)(tile.Price * factor));
        var nextBid = engine.GetMinimumAuctionBid();

        if (!bidder.IsInDebt && nextBid <= maxWilling)
        {
            EnsureCashFromSavings(engine, bidder, (int)nextBid);
            if (engine.PlaceAuctionBid(bidder.Id, (int)nextBid))
                return;
        }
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
            BotDifficulty.Free => Random.Shared.Next(0, 1_500),
            _ => state.RoundNumber < 8 ? 350 : 600
        };

        var liquid = GetLiquidCash(state, player);
        var wantsToBuy = !player.IsInDebt && liquid - tile.Price >= reserve;

        // Free bot occasionally passes impulsively even when able to buy (unless completing a group)
        if (wantsToBuy && player.BotDifficulty == BotDifficulty.Free && !WouldCompleteGroup(state, player.Id, tile.Index)
            && Random.Shared.NextDouble() < 0.22)
        {
            wantsToBuy = false;
        }

        // Pull from bank savings first if cash alone is short
        if (wantsToBuy && player.Money < tile.Price)
            EnsureCashFromSavings(engine, player, tile.Price);

        var canAfford = wantsToBuy && player.Money >= tile.Price;

        // Hard bot (and sometimes Free bot) may borrow from Bank to grab a crucial monopoly tile
        if (!canAfford && !player.IsInDebt
            && (player.BotDifficulty == BotDifficulty.Hard || (player.BotDifficulty == BotDifficulty.Free && Random.Shared.NextDouble() < 0.5))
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

            // 2. Borrow from Bank when eligible (cheaper than selling houses)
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

        // Repay P2P loans first if cash is comfortable
        foreach (var loan in engine.State.ActivePlayerLoans.Where(l => l.BorrowerId == player.Id).ToList())
        {
            if (player.Money >= loan.Principal + 2_000)
                engine.RepayPlayerLoan(loan.Id, loan.Principal);
        }

        // Repay bank loan to avoid progressive rate hike
        var loanReserve = player.BotDifficulty == BotDifficulty.Hard ? 2_000 : 2_800;
        if (player.BankLoan > 0 && player.Money >= loanReserve + 500)
        {
            var pay = Math.Min(player.BankLoan, player.Money - loanReserve);
            if (pay >= 500) engine.RepayBankLoan(player.Id, pay);
        }

        // Deposit only truly excess cash at the end of turn, keeping plenty of liquid cash
        var depRate = engine.GetEffectiveDepositRatePercent();
        var isGolden = engine.State.ActiveMarketEvent?.Type == MarketEventType.GoldenInterestRate;
        var keepCash = player.BotDifficulty == BotDifficulty.Hard ? 4_500 : 5_500;
        var cashThreshold = isGolden ? keepCash + 1_000 : keepCash + 2_000;

        if (player.BotDifficulty == BotDifficulty.Free && Random.Shared.NextDouble() < 0.45)
            return;

        if ((engine.State.Config.AllowFirstLapDeposits || player.LapsCompleted > 0) && player.BankLoan == 0 && depRate >= 5 && player.Money >= cashThreshold)
        {
            var maxTotalDeposit = (int)(GetLiquidCash(engine.State, player) * 0.60);
            var allowedNew = Math.Max(0, maxTotalDeposit - player.BankDeposit);
            var deposit = Math.Min(allowedNew, ((player.Money - keepCash) / 500) * 500);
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
            if (GetLiquidCash(state, player) >= cost + unmortgageBuffer)
            {
                EnsureCashFromSavings(engine, player, cost);
                engine.UnmortgageProperty(player.Id, mortgaged.TileIndex);
            }
        }

        // React to construction market events
        if (mkt == MarketEventType.MaterialInflation && player.BotDifficulty is BotDifficulty.Medium or BotDifficulty.Hard
            && GetLiquidCash(state, player) < 8_000)
            return;

        var buildReserve = mkt == MarketEventType.ConstructionStimulus
            ? (player.BotDifficulty == BotDifficulty.Hard ? 350 : 600)
            : (player.BotDifficulty == BotDifficulty.Easy ? 1_600 : player.BotDifficulty == BotDifficulty.Hard ? 650 : 1_000);
        var maxBuilds = player.BotDifficulty switch
        {
            BotDifficulty.Easy => 1,
            BotDifficulty.Hard => 5,
            BotDifficulty.Free => Random.Shared.Next(1, 5),
            _ => 3
        };

        for (var guard = 0; guard < maxBuilds; guard++)
        {
            var buildable = state.Properties.Values
                .Where(p => p.OwnerId == player.Id && engine.CanBuildHouseIgnoreCash(player.Id, p.TileIndex))
                .OrderBy(p => p.Houses)
                .ThenByDescending(p => state.Tiles[p.TileIndex].Price)
                .FirstOrDefault();
            if (buildable is null) break;

            var cost = engine.GetEffectiveHouseCost(buildable.TileIndex);
            if (GetLiquidCash(state, player) < cost + buildReserve) break;

            EnsureCashFromSavings(engine, player, cost);
            var tier5 = buildable.Houses == 4 ? ChooseTier5Building(engine, player, buildable.TileIndex) : Tier5BuildingType.Hotel;
            engine.BuildHouse(player.Id, buildable.TileIndex, tier5);
        }
    }

    private static Tier5BuildingType ChooseTier5Building(MonopolyEngine engine, PlayerState player, int tileIndex)
    {
        var state = engine.State;
        if (!state.Config.EnableTier5SpecialBuildings || player.BotDifficulty == BotDifficulty.Easy)
            return Tier5BuildingType.Hotel;

        if (player.BotDifficulty == BotDifficulty.Free)
        {
            var all = new[]
            {
                Tier5BuildingType.Hotel, Tier5BuildingType.Mall, Tier5BuildingType.Park,
                Tier5BuildingType.OfficeTower, Tier5BuildingType.Entertainment, Tier5BuildingType.Headquarters
            };
            return all[Random.Shared.Next(all.Length)];
        }

        var tile = state.Tiles[tileIndex];
        var groupProps = tile.ColorGroupId is not null ? engine.GetGroupProperties(tile.ColorGroupId) : [];

        if (player.BankLoan >= 1_500 && !groupProps.Any(p => p.BuildingType == Tier5BuildingType.Headquarters))
            return Tier5BuildingType.Headquarters;
        if (groupProps.Count >= 3 && !groupProps.Any(p => p.BuildingType == Tier5BuildingType.Park))
            return Tier5BuildingType.Park;
        if (player.BotDifficulty == BotDifficulty.Hard && state.ActiveMarketEvent?.Type is MarketEventType.MildRecession or MarketEventType.LiquidityCrisis)
            return Tier5BuildingType.Entertainment;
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

        // Hard bot (and Free bot spontaneously) invests in 25% rival stakes
        var shouldInvest = player.BotDifficulty == BotDifficulty.Hard
            || (player.BotDifficulty == BotDifficulty.Free && Random.Shared.NextDouble() < 0.35);
        if (!shouldInvest) return;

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
        if (!state.Config.EnableLandInsurance) return;
        if (state.Config.RequireFirstLapToBuy && player.LapsCompleted <= 0) return;

        var isFree = player.BotDifficulty == BotDifficulty.Free;
        if (player.BotDifficulty != BotDifficulty.Hard && !isFree) return;
        if (isFree && Random.Shared.NextDouble() > 0.25) return;
        if (engine.GetActiveInsuranceCount(player.Id) >= (isFree ? 2 : 2)) return;

        var candidates = state.Tiles
            .Where(t => t.Type == TileType.Property && t.ColorGroupId is not null
                && state.Properties[t.Index].OwnerId is null
                && !state.Properties[t.Index].IsInsured
                && (isFree || WouldCompleteGroup(state, player.Id, t.Index)))
            .OrderByDescending(t => t.Price)
            .ToList();
        if (candidates.Count == 0) return;

        var target = isFree ? candidates[Random.Shared.Next(candidates.Count)] : candidates[0];
        if (engine.CanBuyOrExtendLandInsurance(player.Id, target.Index, 1, out _))
        {
            var cost = engine.GetLandInsuranceCost(target.Index, 1, player.Id);
            if (player.Money >= cost + 2_000)
                engine.BuyOrExtendLandInsurance(player.Id, target.Index, 1);
        }
    }

    private static bool IsOnTradeCooldown(GameState state, string fromId, string toId)
        => state.TradeRejectCooldownRound.TryGetValue($"{fromId}->{toId}", out var untilRound) && state.RoundNumber < untilRound;

    private static int EstimateRentConcessionValue(MonopolyEngine engine, string landlordId, int percent, int uses)
    {
        if (percent <= 0 || uses <= 0) return 0;
        var ownedProps = engine.State.Properties.Values
            .Where(p => p.OwnerId == landlordId && !p.IsMortgaged)
            .ToList();
        var avgRent = ownedProps.Count == 0
            ? 600
            : (int)Math.Round(ownedProps.Average(p => engine.CalculateRent(p.TileIndex, 7)));
        var baseRent = Math.Max(300, avgRent);
        return (int)Math.Round(baseRent * (percent / 100.0) * uses);
    }

    private static int EstimateSharesValue(GameState state, string recipientId, IEnumerable<int> tileIndices)
        => tileIndices.Sum(idx =>
        {
            if (!state.Properties.TryGetValue(idx, out var prop)) return 0;
            var price = state.Tiles[idx].Price;
            return (int)Math.Round(price * ((prop.OwnerId == recipientId ? state.Config.ShareBuybackPricePercent + 5 : state.Config.ShareBuyPricePercent) / 100.0) * state.Config.ShareStakePercent / 25.0);
        });

    private static (bool Accepted, int ReceiveValue, int NeededValue) EvaluateTradeDetailed(MonopolyEngine engine, PlayerState recipient, TradeOffer offer)
    {
        var state = engine.State;
        var receiveValue = offer.CashOffered
            + offer.JailCardsOffered * state.Config.JailBail
            + offer.PropertiesOffered.Sum(i => state.Tiles[i].Price)
            + (offer.IncludesBailout ? state.Config.JailBail : 0)
            + (int)Math.Round(offer.DeferredCashOffered * 0.85)
            + EstimateRentConcessionValue(engine, offer.FromPlayerId, offer.RentDiscountPercentOffered, offer.RentDiscountUsesOffered)
            + EstimateSharesValue(state, recipient.Id, offer.SharesOffered);

        var giveValue = offer.CashRequested
            + offer.JailCardsRequested * state.Config.JailBail
            + offer.PropertiesRequested.Sum(i => state.Tiles[i].Price)
            + (offer.RequestsBailout ? state.Config.JailBail : 0)
            + (int)Math.Round(offer.DeferredCashRequested * 0.85)
            + EstimateRentConcessionValue(engine, recipient.Id, offer.RentDiscountPercentRequested, offer.RentDiscountUsesRequested)
            + EstimateSharesValue(state, offer.FromPlayerId, offer.SharesRequested);

        if (recipient.BotDifficulty != BotDifficulty.Easy)
        {
            if (offer.PropertiesRequested.Any(idx => WouldCompleteGroup(state, offer.FromPlayerId, idx)))
                giveValue += (int)Math.Round(offer.PropertiesRequested.Sum(i => state.Tiles[i].Price) * (recipient.BotDifficulty == BotDifficulty.Hard ? 0.65 : 0.35));
            if (offer.PropertiesOffered.Any(idx => WouldCompleteGroup(state, recipient.Id, idx)))
                receiveValue += (int)Math.Round(offer.PropertiesOffered.Sum(i => state.Tiles[i].Price) * 0.35);
        }

        var threshold = recipient.BotDifficulty switch
        {
            BotDifficulty.Easy => 0.90,
            BotDifficulty.Hard => 1.25,
            BotDifficulty.Free => 0.85 + Random.Shared.NextDouble() * 0.45,
            _ => 1.10
        };
        var neededValue = (int)Math.Ceiling(giveValue * threshold);
        return (receiveValue >= neededValue, receiveValue, neededValue);
    }

    private static TradeOffer? TryBuildCounterOffer(MonopolyEngine engine, PlayerState bot, TradeOffer incoming, int receiveValue, int neededValue)
    {
        var state = engine.State;
        if (incoming.IsCounterOffer || incoming.RequestsBailout || bot.BotDifficulty == BotDifficulty.Easy) return null;
        if (neededValue <= 0 || receiveValue < neededValue * 0.70) return null;

        var sender = engine.GetPlayer(incoming.FromPlayerId);
        if (sender is null || sender.IsBot || sender.IsBankrupt) return null;

        var shortfall = Math.Max(100, (int)Math.Ceiling((neededValue - receiveValue) / 100.0) * 100);
        var counter = new TradeOffer
        {
            FromPlayerId = bot.Id,
            ToPlayerId = sender.Id,
            CashOffered = incoming.CashRequested,
            CashRequested = incoming.CashOffered,
            PropertiesOffered = [.. incoming.PropertiesRequested],
            PropertiesRequested = [.. incoming.PropertiesOffered],
            JailCardsOffered = incoming.JailCardsRequested,
            JailCardsRequested = incoming.JailCardsOffered,
            RentDiscountPercentOffered = incoming.RentDiscountPercentRequested,
            RentDiscountUsesOffered = incoming.RentDiscountUsesRequested,
            RentDiscountPercentRequested = incoming.RentDiscountPercentOffered,
            RentDiscountUsesRequested = incoming.RentDiscountUsesOffered,
            DeferredCashOffered = incoming.DeferredCashRequested,
            DeferredCashRequested = incoming.DeferredCashOffered,
            SharesOffered = [.. incoming.SharesRequested],
            SharesRequested = [.. incoming.SharesOffered],
            IsCounterOffer = true
        };

        if (sender.Money >= counter.CashRequested + shortfall)
        {
            counter.CashRequested += shortfall;
        }
        else if (state.Config.EnableAdvancedTrades && counter.RentDiscountPercentRequested == 0)
        {
            counter.RentDiscountPercentRequested = shortfall >= 600 ? 50 : 25;
            counter.RentDiscountUsesRequested = 2;
        }
        else if (state.Config.EnableAdvancedTrades && counter.DeferredCashRequested + shortfall <= 5_000)
        {
            counter.DeferredCashRequested += Math.Min(shortfall, 5_000 - counter.DeferredCashRequested);
        }
        else
        {
            return null;
        }

        return counter;
    }

    private static bool TryProposeBailoutRequest(MonopolyEngine engine, PlayerState bot)
    {
        var state = engine.State;
        if (state.BotProposedTradeThisTurn || state.PendingTrade is not null) return false;
        if (!state.Config.EnableAdvancedTrades || bot.BotDifficulty == BotDifficulty.Easy || bot.JailTurns < 1) return false;

        var bail = state.Config.JailBail;
        var target = state.Players
            .Where(p => !p.IsBankrupt && !p.InJail && p.Id != bot.Id && p.Money >= bail + 500 && !IsOnTradeCooldown(state, bot.Id, p.Id))
            .OrderByDescending(p => p.Money)
            .FirstOrDefault();
        if (target is null) return false;

        var offer = new TradeOffer
        {
            FromPlayerId = bot.Id,
            ToPlayerId = target.Id,
            RequestsBailout = true,
            CashOffered = Math.Min(200, Math.Max(0, bot.Money)),
            RentDiscountPercentOffered = 50,
            RentDiscountUsesOffered = 2,
            DeferredCashOffered = bot.Money < 200 ? 600 : 0
        };

        if (engine.ProposeTrade(offer))
        {
            state.BotProposedTradeThisTurn = true;
            return true;
        }
        return false;
    }

    private static bool TryProposeStrategicTrade(MonopolyEngine engine, PlayerState bot)
    {
        var state = engine.State;
        if (state.BotProposedTradeThisTurn || state.PendingTrade is not null || bot.IsInDebt) return false;
        if (bot.BotDifficulty == BotDifficulty.Easy) return false;

        // Find a color group where the bot is missing exactly 1 property owned by a rival
        foreach (var group in state.ColorGroups)
        {
            var groupProps = engine.GetGroupProperties(group.Id);
            if (groupProps.Count <= 1 || groupProps.Any(p => p.Houses > 0)) continue;

            var unownedByBot = groupProps.Where(p => p.OwnerId != bot.Id).ToList();
            if (unownedByBot.Count != 1) continue;

            var targetProp = unownedByBot[0];
            if (targetProp.OwnerId is null || IsOnTradeCooldown(state, bot.Id, targetProp.OwnerId)) continue;

            var owner = engine.GetPlayer(targetProp.OwnerId);
            if (owner is null || owner.IsBankrupt || owner.IsInDebt) continue;

            var tilePrice = state.Tiles[targetProp.TileIndex].Price;
            var fairCash = (int)Math.Round(tilePrice * (bot.BotDifficulty == BotDifficulty.Hard ? 1.15 : 1.05));
            var cashToOffer = Math.Min(Math.Max(0, bot.Money - 500), fairCash);
            var gap = Math.Max(0, fairCash - cashToOffer);

            var offer = new TradeOffer
            {
                FromPlayerId = bot.Id,
                ToPlayerId = owner.Id,
                PropertiesRequested = [targetProp.TileIndex],
                CashOffered = cashToOffer,
                DeferredCashOffered = state.Config.EnableAdvancedTrades ? Math.Min(800, gap) : 0,
                RentDiscountPercentOffered = state.Config.EnableAdvancedTrades && gap > 0 ? 25 : 0,
                RentDiscountUsesOffered = state.Config.EnableAdvancedTrades && gap > 0 ? 2 : 0
            };

            if (engine.ProposeTrade(offer))
            {
                state.BotProposedTradeThisTurn = true;
                return true;
            }
        }

        // Free bot occasionally initiates a spontaneous concession offer
        if (state.Config.EnableAdvancedTrades && bot.BotDifficulty == BotDifficulty.Free && Random.Shared.NextDouble() < 0.15)
        {
            var rival = state.Players
                .Where(p => !p.IsBankrupt && p.Id != bot.Id && p.Money >= 500 && !IsOnTradeCooldown(state, bot.Id, p.Id))
                .FirstOrDefault();
            if (rival is not null)
            {
                var offer = new TradeOffer
                {
                    FromPlayerId = bot.Id,
                    ToPlayerId = rival.Id,
                    RentDiscountPercentOffered = 25,
                    RentDiscountUsesOffered = 2,
                    CashRequested = 300
                };
                if (engine.ProposeTrade(offer))
                {
                    state.BotProposedTradeThisTurn = true;
                    return true;
                }
            }
        }

        return false;
    }

    private static bool WouldCompleteGroup(GameState state, string playerId, int targetTileIndex)
    {
        var tile = state.Tiles[targetTileIndex];
        if (tile.ColorGroupId is null) return false;
        var groupTiles = state.Tiles.Where(t => t.ColorGroupId == tile.ColorGroupId).ToList();
        return groupTiles.Count > 1 && groupTiles.All(t => t.Index == targetTileIndex || state.Properties[t.Index].OwnerId == playerId);
    }
}
