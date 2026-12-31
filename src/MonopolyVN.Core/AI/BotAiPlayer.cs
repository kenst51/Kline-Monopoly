using MonopolyVN.Core.Engine;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Core.AI;

/// <summary>
/// Heuristic Bot AI capable of handling every game phase cleanly without deadlocks.
/// </summary>
public static class BotAiPlayer
{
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
                if (lender.Money >= loanReq.Principal + 2_000 && loanReq.InterestRatePercent >= 8)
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
                if (EvaluateTrade(engine, trade)) engine.AcceptTrade();
                else engine.RejectTrade();
                return;
            }
        }

        if (state.Phase == TurnPhase.InAuction && state.Auction?.CurrentBidderId is { } bidderId)
        {
            var bidder = engine.GetPlayer(bidderId);
            if (bidder is null || !bidder.IsBot) return;
            var tile = state.Tiles[state.Auction.TileIndex];
            var hasSameGroup = tile.ColorGroupId is not null && state.Tiles
                .Any(t => t.ColorGroupId == tile.ColorGroupId && state.Properties[t.Index].OwnerId == bidder.Id);
            var priceFactor = hasSameGroup ? 1.15 : 0.85;
            var maxWilling = Math.Min(bidder.Money - 250, (int)(tile.Price * priceFactor));
            var nextBid = state.Auction.HighestBidderId is null ? 100 : state.Auction.HighestBid + 100;
            if (!bidder.IsInDebt && nextBid <= maxWilling && engine.PlaceAuctionBid(bidder.Id, nextBid))
                return;
            engine.PassAuction(bidder.Id);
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
                var tile = state.Tiles[state.PendingBuyTileIndex];
                var reserve = state.RoundNumber < 8 ? 350 : 600;
                if (!player.IsInDebt && player.Money - tile.Price >= reserve)
                    engine.BuyPendingProperty();
                else if (state.Config.EnableAuction)
                    engine.DeclinePendingProperty();
                else
                    engine.SkipPendingProperty();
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
                    TryRaiseCash(engine, player, 0);
                else
                    TryBuildAndUnmortgage(engine, player);
                engine.EndTurn();
                break;
        }
    }

    private static bool TryRaiseCash(MonopolyEngine engine, PlayerState player, int targetMoney)
    {
        while (player.Money < targetMoney)
        {
            if (player.GetOutOfJailCards.Count > 0)
            {
                engine.SellGetOutOfJailCard(player.Id);
                continue;
            }

            var sellableHouse = engine.State.Properties.Values
                .Where(p => p.OwnerId == player.Id && engine.CanSellHouse(player.Id, p.TileIndex))
                .OrderByDescending(p => engine.State.Tiles[p.TileIndex].HouseCost)
                .FirstOrDefault();
            if (sellableHouse is not null)
            {
                engine.SellHouse(player.Id, sellableHouse.TileIndex);
                continue;
            }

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
        return true;
    }

    private static void TryBuildAndUnmortgage(MonopolyEngine engine, PlayerState player)
    {
        // Unmortgage first if cash is comfortable
        var mortgaged = engine.State.Properties.Values
            .Where(p => p.OwnerId == player.Id && p.IsMortgaged)
            .OrderBy(p => engine.State.Tiles[p.TileIndex].UnmortgageCost)
            .FirstOrDefault();
        if (mortgaged is not null)
        {
            var cost = engine.State.Tiles[mortgaged.TileIndex].UnmortgageCost;
            if (player.Money >= cost + 1_200)
                engine.UnmortgageProperty(player.Id, mortgaged.TileIndex);
        }

        // Build evenly up to 3 houses safely keeping reserve
        for (var guard = 0; guard < 3; guard++)
        {
            var buildable = engine.State.Properties.Values
                .Where(p => p.OwnerId == player.Id && engine.CanBuildHouse(player.Id, p.TileIndex))
                .OrderBy(p => p.Houses)
                .ThenByDescending(p => engine.State.Tiles[p.TileIndex].Price)
                .FirstOrDefault();
            if (buildable is null) break;
            var cost = engine.State.Tiles[buildable.TileIndex].HouseCost;
            if (player.Money < cost + 1_000) break;
            engine.BuildHouse(player.Id, buildable.TileIndex);
        }
    }

    private static bool EvaluateTrade(MonopolyEngine engine, TradeOffer offer)
    {
        var receiveValue = offer.CashOffered
            + offer.JailCardsOffered * 500
            + offer.PropertiesOffered.Sum(i => engine.State.Tiles[i].Price)
            + (offer.IncludesBailout ? 500 : 0);
        var giveValue = offer.CashRequested
            + offer.JailCardsRequested * 500
            + offer.PropertiesRequested.Sum(i => engine.State.Tiles[i].Price)
            + (offer.RequestsBailout ? 500 : 0);
        return receiveValue >= giveValue * 1.1;
    }
}
