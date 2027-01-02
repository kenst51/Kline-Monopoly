using System.Text.Json;
using System.Text.Json.Serialization;
using MonopolyVN.Core.Models;

namespace MonopolyVN.Core.Engine;

/// <summary>
/// Pure C# Monopoly state machine covering flexible dice rolling, dynamic board indices,
/// auctions, even building, mortgages, jail amnesty on turn 5, bailouts, get-out-of-jail card sale,
/// 3-turn debt recovery, and finite/unlimited bank liquidity.
/// </summary>
public sealed class MonopolyEngine
{
    private static readonly JsonSerializerOptions SaveOptions = new()
    {
        WriteIndented = false,
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    private Random _rng;

    public GameState State { get; private set; }

    public MonopolyEngine(GameState state, int? seed = null)
    {
        State = state;
        _rng = new Random(seed ?? state.RngSeed);
    }

    public static MonopolyEngine StartNewGame(IReadOnlyList<PlayerSetup> players, GameConfig config, int? seed = null)
    {
        var state = DynamicBoardBuilder.CreateGame(players, config, seed);
        return new MonopolyEngine(state, state.RngSeed);
    }

    public string SerializeState() => JsonSerializer.Serialize(State, SaveOptions);

    public static MonopolyEngine? LoadFromJson(string json)
    {
        try
        {
            var state = JsonSerializer.Deserialize<GameState>(json, SaveOptions);
            if (state is null || state.SaveVersion > GameState.CurrentSaveVersion || state.Players.Count < 2 || state.Tiles.Count < 40)
                return null;
            if (state.BoardWidthUnits <= 0 || state.Tiles.All(t => t.LayoutX == 0 && t.LayoutY == 0))
                BoardLayoutCalculator.ApplyLayout(state);
            return new MonopolyEngine(state, state.RngSeed);
        }
        catch
        {
            return null;
        }
    }

    public bool ExecuteOnlineAction(OnlineGameAction action)
    {
        if (State.Phase == TurnPhase.GameOver || string.IsNullOrWhiteSpace(action.ActorPlayerId))
            return false;

        var actor = GetPlayer(action.ActorPlayerId);
        if (actor is null || actor.IsBankrupt)
            return false;

        var isTurnOwner = State.CurrentPlayer.Id == actor.Id;

        try
        {
            switch (action.Type)
            {
                case OnlineActionType.RollBoth:
                    if (!isTurnOwner || (State.Phase != TurnPhase.WaitingForRoll && !CanTakeBonusDoubleRoll)) return false;
                    RollBothDice();
                    return true;

                case OnlineActionType.RollFirst:
                    if (!isTurnOwner || (State.Phase != TurnPhase.WaitingForRoll && !CanTakeBonusDoubleRoll)) return false;
                    RollFirstDie();
                    return true;

                case OnlineActionType.RollSecond:
                    if (!isTurnOwner || State.Phase != TurnPhase.WaitingForSecondDie) return false;
                    RollSecondDie();
                    return true;

                case OnlineActionType.BuyProperty:
                    return isTurnOwner && BuyPendingProperty();

                case OnlineActionType.DeclineProperty:
                    if (!isTurnOwner || State.Phase != TurnPhase.AwaitingBuyDecision) return false;
                    DeclinePendingProperty();
                    return true;

                case OnlineActionType.SkipProperty:
                    if (!isTurnOwner || State.Phase != TurnPhase.AwaitingBuyDecision) return false;
                    SkipPendingProperty();
                    return true;

                case OnlineActionType.PlaceAuctionBid:
                    return PlaceAuctionBid(actor.Id, action.Amount);

                case OnlineActionType.PassAuction:
                    if (State.Phase != TurnPhase.InAuction || State.Auction?.CurrentBidderId != actor.Id) return false;
                    PassAuction(actor.Id);
                    return true;

                case OnlineActionType.AcknowledgeCard:
                    if (!isTurnOwner || State.Phase != TurnPhase.AwaitingCardAck) return false;
                    AcknowledgeDrawnCard();
                    return true;

                case OnlineActionType.BuildHouse:
                    var t5 = Enum.IsDefined(typeof(Tier5BuildingType), action.IntArg) && action.IntArg > 0
                        ? (Tier5BuildingType)action.IntArg
                        : Tier5BuildingType.Hotel;
                    return isTurnOwner && BuildHouse(actor.Id, action.TileIndex, t5);

                case OnlineActionType.SellHouse:
                    return SellHouse(actor.Id, action.TileIndex);

                case OnlineActionType.MortgageProperty:
                    return MortgageProperty(actor.Id, action.TileIndex);

                case OnlineActionType.UnmortgageProperty:
                    return UnmortgageProperty(actor.Id, action.TileIndex);

                case OnlineActionType.BuyLandInsurance:
                    return isTurnOwner && BuyOrExtendLandInsurance(actor.Id, action.TileIndex, action.Amount);

                case OnlineActionType.CancelLandInsurance:
                    return isTurnOwner && CancelLandInsurance(actor.Id, action.TileIndex);

                case OnlineActionType.BuyPropertyShare:
                    return isTurnOwner && BuyPropertyShare(actor.Id, action.TileIndex);

                case OnlineActionType.BuybackPropertyShare:
                    return isTurnOwner && BuybackPropertyShare(actor.Id, action.TileIndex);

                case OnlineActionType.UseJailCard:
                    return isTurnOwner && UseGetOutOfJailCard(actor.Id);

                case OnlineActionType.SellJailCard:
                    return SellGetOutOfJailCard(actor.Id);

                case OnlineActionType.DepositBank:
                    return isTurnOwner && DepositToBank(actor.Id, action.Amount);

                case OnlineActionType.WithdrawBank:
                    return isTurnOwner && WithdrawFromBank(actor.Id, action.Amount);

                case OnlineActionType.TakeBankLoan:
                    return isTurnOwner && TakeBankLoan(actor.Id, action.Amount);

                case OnlineActionType.RepayBankLoan:
                    return isTurnOwner && RepayBankLoan(actor.Id, action.Amount);

                case OnlineActionType.ProposePlayerLoan:
                    return isTurnOwner && !string.IsNullOrEmpty(action.StringArg)
                        && ProposePlayerLoan(actor.Id, action.StringArg, action.Amount, action.IntArg);

                case OnlineActionType.AcceptPlayerLoan:
                    if (State.PendingLoanRequest?.LenderId != actor.Id) return false;
                    return AcceptPlayerLoan();

                case OnlineActionType.RejectPlayerLoan:
                    if (State.PendingLoanRequest?.LenderId != actor.Id) return false;
                    RejectPlayerLoan();
                    return true;

                case OnlineActionType.RepayPlayerLoan:
                    if (string.IsNullOrEmpty(action.StringArg)) return false;
                    var loan = State.ActivePlayerLoans.FirstOrDefault(l => l.Id == action.StringArg);
                    if (loan is null || loan.BorrowerId != actor.Id) return false;
                    return RepayPlayerLoan(action.StringArg, action.Amount);

                case OnlineActionType.ProposeTrade:
                    if (!isTurnOwner || action.TradeOffer is null) return false;
                    action.TradeOffer.FromPlayerId = actor.Id;
                    return ProposeTrade(action.TradeOffer);

                case OnlineActionType.AcceptTrade:
                    if (State.PendingTrade?.ToPlayerId != actor.Id) return false;
                    return AcceptTrade();

                case OnlineActionType.RejectTrade:
                    if (State.PendingTrade?.ToPlayerId != actor.Id) return false;
                    RejectTrade();
                    return true;

                case OnlineActionType.EndTurn:
                    if (!isTurnOwner || State.Phase != TurnPhase.TurnEndReady) return false;
                    EndTurn();
                    return true;

                case OnlineActionType.Surrender:
                    if (!isTurnOwner) return false;
                    Surrender(actor.Id);
                    return true;

                case OnlineActionType.DeclareBankruptcy:
                    if (!isTurnOwner || State.Phase != TurnPhase.ResolvingDebt) return false;
                    DeclareBankruptcy(actor.Id);
                    return true;

                default:
                    return false;
            }
        }
        catch
        {
            return false;
        }
    }

    // ---------- Dice & Movement ----------

    public bool CanTakeBonusDoubleRoll =>
        State.Phase == TurnPhase.TurnEndReady
        && State.BonusRollAvailable
        && !State.CurrentPlayer.InJail
        && !State.ExitedJailByDoubleThisTurn
        && !State.CurrentPlayer.IsBankrupt;

    public (int Die1, int Die2) RollBothDice(int? fixedDie1 = null, int? fixedDie2 = null)
    {
        if (State.Phase != TurnPhase.WaitingForRoll && !CanTakeBonusDoubleRoll)
            throw new InvalidOperationException("Không thể tung 2 xúc xắc ở trạng thái hiện tại.");

        State.BonusRollAvailable = false;
        var d1 = fixedDie1 ?? _rng.Next(1, 7);
        var d2 = fixedDie2 ?? _rng.Next(1, 7);
        CompleteDiceRoll(d1, d2);
        return (d1, d2);
    }

    public int RollFirstDie(int? fixedDie1 = null)
    {
        if (State.Phase != TurnPhase.WaitingForRoll && !CanTakeBonusDoubleRoll)
            throw new InvalidOperationException("Không thể tung viên thứ nhất ở trạng thái hiện tại.");

        State.BonusRollAvailable = false;
        State.Die1 = fixedDie1 ?? _rng.Next(1, 7);
        State.Phase = TurnPhase.WaitingForSecondDie;
        Emit(GameEventType.Info, $"{State.CurrentPlayer.Name} tung viên thứ nhất được {State.Die1}.", State.CurrentPlayer.Id);
        return State.Die1;
    }

    public (int Die1, int Die2) RollSecondDie(int? fixedDie2 = null)
    {
        if (State.Phase != TurnPhase.WaitingForSecondDie)
            throw new InvalidOperationException("Cần tung viên thứ nhất trước.");

        var d2 = fixedDie2 ?? _rng.Next(1, 7);
        CompleteDiceRoll(State.Die1, d2);
        return (State.Die1, d2);
    }

    public List<int> GetPotentialTargets(string playerId, int firstDie)
    {
        var player = GetPlayer(playerId);
        if (player is null) return [];
        var list = new List<int>(6);
        for (var d2 = 1; d2 <= 6; d2++)
            list.Add((player.Position + firstDie + d2) % State.Tiles.Count);
        return list;
    }

    private void CompleteDiceRoll(int d1, int d2)
    {
        var player = State.CurrentPlayer;
        State.Die1 = d1;
        State.Die2 = d2;
        State.RolledDouble = d1 == d2;
        State.BonusRollAvailable = false;
        State.ExitedJailByDoubleThisTurn = false;
        player.Stats.TurnsTaken++;

        if (State.RolledDouble) player.Stats.DoublesRolled++;
        Emit(GameEventType.DiceRolled, $"{player.Name} tung được {d1} + {d2} = {d1 + d2}{(State.RolledDouble ? " (đổ đôi)" : "")}.", player.Id);

        if (player.InJail)
        {
            HandleJailRoll(player, d1, d2);
            return;
        }

        if (State.RolledDouble)
        {
            player.ConsecutiveDoubles++;
            if (player.ConsecutiveDoubles >= 3)
            {
                SendToJail(player, "Đổ đôi 3 lần liên tiếp.");
                State.Phase = TurnPhase.TurnEndReady;
                return;
            }
            State.BonusRollAvailable = true;
        }
        else
        {
            player.ConsecutiveDoubles = 0;
        }

        MovePlayerBySteps(player, d1 + d2, grantGoBonus: true);
        ResolveCurrentTile(player);
    }

    private void HandleJailRoll(PlayerState player, int d1, int d2)
    {
        player.JailTurns++;

        if (d1 == d2)
        {
            ReleaseFromJail(player, $"{player.Name} đổ đôi và ra khỏi Trại Giam.");
            State.ExitedJailByDoubleThisTurn = true;
            MovePlayerBySteps(player, d1 + d2, grantGoBonus: true);
            ResolveCurrentTile(player);
            return;
        }

        // Force payment at the configured threshold when the player can afford bail.
        if (player.JailTurns >= State.Config.JailForcedPaymentTurns && player.Money >= State.Config.JailBail)
        {
            PayToBank(player, State.Config.JailBail, asTaxOrPenalty: false);
            ReleaseFromJail(player, $"{player.Name} hết {State.Config.JailForcedPaymentTurns} lượt, đóng {State.Config.JailBail}K bảo lãnh để ra tù.");
            MovePlayerBySteps(player, d1 + d2, grantGoBonus: true);
            ResolveCurrentTile(player);
            return;
        }

        // Amnesty applies at its configured threshold if payment was not possible.
        if (player.JailTurns >= State.Config.JailAmnestyTurns)
        {
            ReleaseFromJail(player, $"{player.Name} được ân xá ra tù miễn phí ở lượt thứ {State.Config.JailAmnestyTurns}.");
            Emit(GameEventType.JailAmnesty, $"{player.Name} nhận ân xá lượt {State.Config.JailAmnestyTurns}.", player.Id);
            MovePlayerBySteps(player, d1 + d2, grantGoBonus: true);
            ResolveCurrentTile(player);
            return;
        }

        var note = player.JailTurns >= State.Config.JailForcedPaymentTurns
            ? $"{player.Name} chưa đủ {State.Config.JailBail}K, ở lại tù (lượt {player.JailTurns}/{State.Config.JailAmnestyTurns} chờ ân xá)."
            : $"{player.Name} không đổ đôi, tiếp tục ở Trại Giam (lượt {player.JailTurns}/{State.Config.JailForcedPaymentTurns}).";
        Emit(GameEventType.Info, note, player.Id);
        State.Phase = TurnPhase.TurnEndReady;
    }

    public bool UseGetOutOfJailCard(string playerId)
    {
        var player = GetPlayer(playerId);
        if (player is null || !player.InJail || player.Id != State.CurrentPlayer.Id) return false;
        if (State.Phase != TurnPhase.WaitingForRoll) return false;
        if (player.GetOutOfJailCards.Count == 0) return false;

        var card = player.GetOutOfJailCards[0];
        player.GetOutOfJailCards.RemoveAt(0);
        ReturnCardToDeck(card);
        ReleaseFromJail(player, $"{player.Name} dùng Thẻ Ra Tù Miễn Phí.");
        return true;
    }

    public bool SellGetOutOfJailCard(string playerId)
    {
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt || player.GetOutOfJailCards.Count == 0) return false;

        var card = player.GetOutOfJailCards[0];
        player.GetOutOfJailCards.RemoveAt(0);
        ReturnCardToDeck(card);
        var received = PayFromBank(player, State.Config.JailBail);
        Emit(GameEventType.MoneyChanged, $"{player.Name} bán Thẻ Ra Tù Miễn Phí cho Ngân hàng (+{received:N0}K).", player.Id, amount: received);
        CheckDebtClearedOrRecovered(player);
        return true;
    }

    private void ReleaseFromJail(PlayerState player, string message)
    {
        player.InJail = false;
        player.JailTurns = 0;
        player.ConsecutiveDoubles = 0;
        Emit(GameEventType.JailExited, message, player.Id);
    }

    private void SendToJail(PlayerState player, string reason)
    {
        player.Position = State.JailIndex;
        player.InJail = true;
        player.JailTurns = 0;
        player.ConsecutiveDoubles = 0;
        player.Stats.TimesInJail++;
        State.BonusRollAvailable = false;
        Emit(GameEventType.JailEntered, $"{player.Name} vào Trại Giam. {reason}", player.Id, tileIndex: State.JailIndex);
    }

    private void GrantGoBonus(PlayerState player)
    {
        player.LapsCompleted++;
        var goAmount = State.Config.GoBonus + (State.ActiveMarketEvent?.Type == MarketEventType.TourismBoom ? 500 : 0);
        var bonus = PayFromBank(player, goAmount);
        Emit(GameEventType.MoneyChanged, $"{player.Name} qua ô Xuất Phát (+{bonus:N0}K).", player.Id, amount: bonus, tileIndex: State.GoIndex);
        ProcessLapBanking(player);
        CheckDebtClearedOrRecovered(player);
    }

    private void MovePlayerBySteps(PlayerState player, int steps, bool grantGoBonus)
    {
        var count = State.Tiles.Count;
        var oldPos = player.Position;
        var newPos = (oldPos + steps) % count;
        if (newPos < 0) newPos += count;

        if (grantGoBonus && steps > 0 && oldPos + steps >= count)
            GrantGoBonus(player);

        player.Position = newPos;
        Emit(GameEventType.PlayerMoved, $"{player.Name} di chuyển tới {State.Tiles[newPos].Name}.", player.Id, tileIndex: newPos);
    }

    private void MovePlayerToTile(PlayerState player, int targetIndex, bool grantGoBonus)
    {
        targetIndex = ((targetIndex % State.Tiles.Count) + State.Tiles.Count) % State.Tiles.Count;
        if (grantGoBonus && targetIndex <= player.Position)
            GrantGoBonus(player);
        player.Position = targetIndex;
        Emit(GameEventType.PlayerMoved, $"{player.Name} di chuyển tới {State.Tiles[targetIndex].Name}.", player.Id, tileIndex: targetIndex);
    }

    // ---------- Tile Resolution ----------

    private void ResolveCurrentTile(PlayerState player)
    {
        if (player.IsBankrupt) return;

        var tile = State.Tiles[player.Position];
        switch (tile.Type)
        {
            case TileType.Go:
            case TileType.Jail:
                State.Phase = TurnPhase.TurnEndReady;
                break;

            case TileType.FreeParking:
                if (State.Config.EnableFreeParkingJackpot && State.FreeParkingPot > 0)
                {
                    var pot = State.FreeParkingPot;
                    State.FreeParkingPot = 0;
                    player.Money += pot;
                    Emit(GameEventType.MoneyChanged, $"{player.Name} nhận trọn quỹ Bãi Đậu Xe (+{pot:N0}K).", player.Id, amount: pot, tileIndex: tile.Index);
                    CheckDebtClearedOrRecovered(player);
                }
                State.Phase = TurnPhase.TurnEndReady;
                break;

            case TileType.GoToJail:
                SendToJail(player, "Dừng tại ô Vào Tù.");
                State.Phase = TurnPhase.TurnEndReady;
                break;

            case TileType.Tax:
                ChargePlayer(player, GetTaxAmount(tile.Index), creditorId: null, isTaxOrPenalty: true, $"Nộp {tile.Name} ({GetTaxAmount(tile.Index):N0}K).");
                break;

            case TileType.Chance:
                DrawCard(player, CardDeckType.Chance);
                break;

            case TileType.CommunityChest:
                DrawCard(player, CardDeckType.CommunityChest);
                break;

            case TileType.Property:
            case TileType.Transport:
            case TileType.Utility:
                ResolveOwnableTile(player, tile);
                break;
        }
    }

    private void ResolveOwnableTile(PlayerState player, BoardTile tile)
    {
        var prop = State.Properties[tile.Index];
        if (prop.OwnerId is null)
        {
            if (prop.IsInsured && prop.InsuredByPlayerId != player.Id)
            {
                var insurer = GetPlayer(prop.InsuredByPlayerId);
                Emit(GameEventType.Info, $"{tile.Name} đang được {insurer?.Name ?? "người chơi khác"} bảo hiểm ({FormatRemainingTime(prop.InsuranceSecondsRemaining)}).", player.Id, tileIndex: tile.Index);
                State.Phase = TurnPhase.TurnEndReady;
                return;
            }
            if (State.Config.RequireFirstLapToBuy && player.LapsCompleted <= 0)
            {
                Emit(GameEventType.Info, $"{player.Name} chưa đi hết vòng đầu nên chưa được mua {tile.Name}.", player.Id, tileIndex: tile.Index);
                State.Phase = TurnPhase.TurnEndReady;
                return;
            }
            var botLiquid = player.Money + (State.Config.EnableBanking ? player.BankDeposit : 0);
            if (player.IsInDebt || (player.IsBot && botLiquid < tile.Price))
            {
                if (State.Config.EnableAuction)
                {
                    StartAuction(tile.Index);
                }
                else
                {
                    Emit(GameEventType.Info, $"{player.Name} không đủ tiền để mua {tile.Name}.", player.Id, tileIndex: tile.Index);
                    State.Phase = TurnPhase.TurnEndReady;
                }
            }
            else
            {
                State.PendingBuyTileIndex = tile.Index;
                State.Phase = TurnPhase.AwaitingBuyDecision;
            }
            return;
        }

        if (prop.OwnerId == player.Id || prop.IsMortgaged)
        {
            State.Phase = TurnPhase.TurnEndReady;
            return;
        }

        var rent = CalculateRent(tile.Index, State.LastDiceTotal);
        var owner = GetPlayer(prop.OwnerId);
        if (owner is null || owner.IsBankrupt)
        {
            State.Phase = TurnPhase.TurnEndReady;
            return;
        }

        var concession = State.ActiveRentConcessions
            .Where(c => c.LandlordId == owner.Id && c.BeneficiaryId == player.Id && c.RemainingUses > 0)
            .OrderByDescending(c => c.DiscountPercent)
            .FirstOrDefault();
        var concessionNote = string.Empty;
        if (concession is not null)
        {
            concession.RemainingUses--;
            var left = concession.RemainingUses;
            if (left <= 0) State.ActiveRentConcessions.Remove(concession);

            if (concession.DiscountPercent >= 100)
            {
                Emit(GameEventType.Info, $"{player.Name} được miễn 100% tiền thuê {tile.Name} của {owner.Name} (còn {left} lần).", player.Id, owner.Id, tileIndex: tile.Index);
                State.Phase = TurnPhase.TurnEndReady;
                return;
            }

            rent = (int)Math.Round(rent * (100 - concession.DiscountPercent) / 100.0);
            concessionNote = $"giảm {concession.DiscountPercent}% ưu đãi (còn {left} lần)";
        }

        var isShareholder = prop.ShareholderPlayerId == player.Id;
        if (isShareholder)
            rent = (int)Math.Round(rent * (100 - State.Config.ShareStakePercent) / 100.0);

        prop.TotalRentCollected += rent;
        player.Stats.TotalRentPaid += rent;
        owner.Stats.TotalRentCollected += rent;

        var shareholder = !isShareholder && prop.ShareholderPlayerId is not null
            ? GetPlayer(prop.ShareholderPlayerId)
            : null;
        if (shareholder is not null && !shareholder.IsBankrupt && shareholder.Id != owner.Id && rent > 0)
        {
            var dividend = (int)Math.Round(rent * State.Config.ShareStakePercent / 100.0);
            var ownerShare = rent - dividend;
            var suffix = string.IsNullOrEmpty(concessionNote) ? "" : $" ({concessionNote})";
            ChargePlayer(player, ownerShare, owner.Id, isTaxOrPenalty: false, $"{player.Name} trả {ownerShare:N0}K tiền thuê {tile.Name} cho {owner.Name}{suffix}.");
            if (dividend > 0)
            {
                player.Money -= dividend;
                shareholder.Money += dividend;
                Emit(GameEventType.MoneyTransfer, $"{shareholder.Name} nhận cổ tức +{dividend:N0}K từ cổ phần {tile.Name}.", player.Id, shareholder.Id, dividend, tile.Index);
            }
        }
        else
        {
            var tags = new List<string>();
            if (!string.IsNullOrEmpty(concessionNote)) tags.Add(concessionNote);
            if (isShareholder) tags.Add($"giảm {State.Config.ShareStakePercent}% cổ đông");
            var suffix = tags.Count > 0 ? $" ({string.Join(", ", tags)})" : "";
            var note = $"{player.Name} trả {rent:N0}K tiền thuê {tile.Name} cho {owner.Name}{suffix}.";
            ChargePlayer(player, rent, owner.Id, isTaxOrPenalty: false, note);
        }

        if (prop.Houses == 5 && prop.BuildingType == Tier5BuildingType.Mall && !owner.IsBankrupt)
        {
            var commBonus = PayFromBank(owner, 300);
            if (commBonus > 0)
                Emit(GameEventType.MoneyChanged, $"{owner.Name} nhận +{commBonus:N0}K hoa hồng từ Trung Tâm Thương Mại {tile.Name}.", owner.Id, amount: commBonus, tileIndex: tile.Index);
        }
    }

    public int CalculateRent(int tileIndex, int diceTotal, int multiplier = 1)
    {
        var tile = State.Tiles[tileIndex];
        var prop = State.Properties[tileIndex];
        if (prop.OwnerId is null || prop.IsMortgaged) return 0;

        int rent;
        if (tile.Type == TileType.Transport)
        {
            var ownedCount = State.Tiles.Count(t =>
                t.Type == TileType.Transport &&
                State.Properties[t.Index].OwnerId == prop.OwnerId &&
                !State.Properties[t.Index].IsMortgaged);
            rent = tile.Rents[Math.Clamp(ownedCount - 1, 0, tile.Rents.Length - 1)];
        }
        else if (tile.Type == TileType.Utility)
        {
            var ownedCount = State.Tiles.Count(t =>
                t.Type == TileType.Utility &&
                State.Properties[t.Index].OwnerId == prop.OwnerId &&
                !State.Properties[t.Index].IsMortgaged);
            var factor = ownedCount >= 2 ? tile.Rents[1] : tile.Rents[0];
            rent = factor * Math.Max(2, diceTotal);
        }
        else
        {
            var level = Math.Clamp(prop.Houses, 0, 5);
            rent = tile.Rents[Math.Min(level, tile.Rents.Length - 1)];
            if (level == 0 && tile.ColorGroupId is not null && OwnsFullColorGroup(prop.OwnerId, tile.ColorGroupId) && !ColorGroupHasMortgage(tile.ColorGroupId))
                rent *= 2;
            else if (level == 5)
            {
                var tier5Factor = prop.BuildingType switch
                {
                    Tier5BuildingType.Mall => 0.80,
                    Tier5BuildingType.Park => 0.65,
                    Tier5BuildingType.OfficeTower => 0.75,
                    Tier5BuildingType.Entertainment => 0.85,
                    Tier5BuildingType.Headquarters => 0.85,
                    _ => 1.0
                };
                rent = (int)Math.Round(rent * tier5Factor);
                if (prop.BuildingType == Tier5BuildingType.Entertainment && State.RolledDouble)
                    rent = (int)Math.Round(rent * 1.30);
            }

            if (tile.ColorGroupId is not null)
            {
                var parkCount = GetGroupProperties(tile.ColorGroupId).Count(p =>
                    p.TileIndex != tileIndex && p.OwnerId == prop.OwnerId && !p.IsMortgaged
                    && p.Houses == 5 && p.BuildingType == Tier5BuildingType.Park);
                if (parkCount > 0)
                    rent = (int)Math.Round(rent * (1.0 + 0.25 * parkCount));
            }
        }

        var total = rent * multiplier;
        var ev = State.ActiveMarketEvent;
        if (ev is not null)
        {
            var isEntertainmentImmune = prop.Houses == 5 && prop.BuildingType == Tier5BuildingType.Entertainment;
            var rentFactor = 1.0;
            switch (ev.Type)
            {
                case MarketEventType.LocalLandBoom when tile.ColorGroupId == ev.TargetColorGroupId:
                    rentFactor *= 1.40;
                    break;
                case MarketEventType.MildRecession when !isEntertainmentImmune:
                    rentFactor *= 0.70;
                    break;
                case MarketEventType.LiquidityCrisis when !isEntertainmentImmune:
                    rentFactor *= 0.55;
                    break;
                case MarketEventType.TransitPeak when tile.Type is TileType.Transport or TileType.Utility:
                    rentFactor *= 1.50;
                    break;
                case MarketEventType.TourismBoom when tile.Type == TileType.Property && prop.Houses > 0:
                    rentFactor *= 1.35;
                    break;
            }
            total = (int)Math.Round(total * rentFactor);
        }

        return Math.Max(0, (int)Math.Min(int.MaxValue, Math.Round(total * (State.Config.RentMultiplierPercent / 100.0))));
    }

    public int GetTaxAmount(int tileIndex)
        => (int)Math.Min(int.MaxValue, Math.Round(State.Tiles[tileIndex].TaxAmount * (State.Config.TaxMultiplierPercent / 100.0)));

    // ---------- Market Events (Real-time Tiered Probability) ----------

    public bool TickMarketEvents(int elapsedSeconds)
    {
        if (!State.Config.EnableMarketEvents || elapsedSeconds <= 0 || State.Phase == TurnPhase.GameOver)
            return false;

        if (State.ActiveMarketEvent is { } active)
        {
            active.SecondsRemaining = Math.Max(0, active.SecondsRemaining - elapsedSeconds);
            if (active.SecondsRemaining == 0)
            {
                var ended = active.Title;
                State.ActiveMarketEvent = null;
                State.MarketSecondsUntilNextCheck = Math.Max(30, State.Config.MarketCheckIntervalSeconds);
                Emit(GameEventType.Info, $"Sự kiện thị trường \"{ended}\" đã kết thúc. Thị trường trở lại bình ổn.");
            }
            return true;
        }

        State.MarketSecondsUntilNextCheck = Math.Max(0, State.MarketSecondsUntilNextCheck - elapsedSeconds);
        if (State.MarketSecondsUntilNextCheck == 0)
        {
            State.MarketSecondsUntilNextCheck = Math.Max(30, State.Config.MarketCheckIntervalSeconds);
            RollAndTriggerMarketEvent(_rng.NextDouble() * 100.0);
        }
        return true;
    }

    public MarketEventType? SelectMarketEvent(double rollPercent)
    {
        var chance = State.Config.MarketEventChancePercent;
        if (!double.IsFinite(rollPercent) || rollPercent < 0 || rollPercent >= chance) return null;
        var rules = Enum.GetValues<MarketEventType>()
            .Select(type => (Type: type, Rule: State.Config.GetMarketEventRule(type))).ToList();
        var totalWeight = rules.Sum(entry => entry.Rule.Weight);
        if (totalWeight <= 0) return null;
        var target = rollPercent * totalWeight / chance;
        var cumulative = 0.0;
        foreach (var entry in rules)
        {
            cumulative += entry.Rule.Weight;
            if (target < cumulative) return entry.Type;
        }
        return null;
    }

    private void RollAndTriggerMarketEvent(double rollPercent)
    {
        if (SelectMarketEvent(rollPercent) is { } type)
            ForceMarketEvent(type, State.Config.GetMarketEventRule(type).DurationSeconds);
    }

    public void ForceMarketEvent(MarketEventType type, int durationSeconds, string? targetColorGroupId = null)
    {
        string? groupId = targetColorGroupId;
        string groupName = string.Empty;
        if (type == MarketEventType.LocalLandBoom && State.ColorGroups.Count > 0)
        {
            var group = !string.IsNullOrEmpty(groupId)
                ? State.ColorGroups.FirstOrDefault(g => g.Id == groupId) ?? State.ColorGroups[0]
                : State.ColorGroups[_rng.Next(State.ColorGroups.Count)];
            groupId = group.Id;
            groupName = group.Name;
        }

        var (rarity, title, desc) = type switch
        {
            MarketEventType.ConstructionStimulus => ("Phổ biến", "Kích cầu đô thị", "Giảm 25% chi phí xây nhà & công trình."),
            MarketEventType.MaterialInflation => ("Phổ biến", "Lạm phát vật liệu", "Tăng 30% chi phí xây nhà & công trình."),
            MarketEventType.LocalLandBoom => ("Phổ biến", $"Sốt đất: {groupName}", $"Tiền thuê nhóm {groupName} tăng +40%."),
            MarketEventType.GoldenInterestRate => ("Phổ biến", "Lãi suất vàng", "Lãi gửi tiết kiệm Ngân hàng +3%/vòng."),
            MarketEventType.MildRecession => ("Trung bình", "Suy thoái nhẹ", "Tiền thuê toàn bản đồ giảm 30%."),
            MarketEventType.TransitPeak => ("Trung bình", "Cao điểm giao thông", "Thuê Trạm Giao Thông & Tiện Ích x1.5."),
            MarketEventType.CreditCrunch => ("Trung bình", "Siết tín dụng", $"Lãi vay Ngân hàng +4%/vòng, giá mua cổ phần {State.Config.ShareCreditCrunchPricePercent}% giá đất."),
            MarketEventType.TourismBoom => ("Hiếm", "Bùng nổ du lịch", "Thuê ô có nhà +35%, qua Xuất Phát +500K."),
            _ => ("Hiếm", "Khủng hoảng thanh khoản", "Thuê -45%, bảo hiểm -20%, chuộc thế chấp chỉ trả gốc, miễn phí.")
        };

        State.ActiveMarketEvent = new MarketEventState
        {
            Type = type,
            RarityLabel = rarity,
            Title = title,
            Description = desc,
            TargetColorGroupId = groupId,
            SecondsRemaining = Math.Max(1, durationSeconds)
        };
        Emit(GameEventType.Info, $"[Thị trường · {rarity}] {title}: {desc}");
    }

    public int GetEffectiveHouseCost(int tileIndex)
    {
        var baseCost = State.Tiles[tileIndex].HouseCost;
        return State.ActiveMarketEvent?.Type switch
        {
            MarketEventType.ConstructionStimulus => (int)Math.Round(baseCost * 0.75),
            MarketEventType.MaterialInflation => (int)Math.Round(baseCost * 1.30),
            _ => baseCost
        };
    }

    public int GetBuildingRefund(int tileIndex)
        => (int)((long)State.Tiles[tileIndex].HouseCost * State.Config.BuildingRefundPercent / 100);

    public int GetMortgageValue(int tileIndex)
        => (int)((long)State.Tiles[tileIndex].Price * State.Config.MortgagePercent / 100);

    public int GetEffectiveUnmortgageCost(int tileIndex)
    {
        var principal = GetMortgageValue(tileIndex);
        return State.ActiveMarketEvent?.Type == MarketEventType.LiquidityCrisis
            ? principal
            : (int)Math.Min(int.MaxValue, principal + ((long)principal * State.Config.MortgageInterestPercent + 99) / 100);
    }

    // A long minimum prevents overflow from turning a maximum bid into a cheap bid.
    public long GetMinimumAuctionBid()
        => State.Auction?.HighestBidderId is null
            ? State.Config.AuctionStartingBid
            : (long)State.Auction.HighestBid + State.Config.AuctionBidIncrement;

    public int GetEffectiveDepositRatePercent()
        => State.Config.DepositInterestRatePercent + (State.ActiveMarketEvent?.Type == MarketEventType.GoldenInterestRate ? 3 : 0);

    public int GetEffectiveLoanRatePercent(PlayerState player)
    {
        var rate = State.Config.LoanInterestRatePercent;
        if (State.Config.EnableProgressiveLoanRate)
            rate += Math.Min(10, player.LoanLapsHeld * 2);
        if (State.ActiveMarketEvent?.Type == MarketEventType.CreditCrunch)
            rate += 4;
        var hqCount = State.Properties.Values.Count(p =>
            p.OwnerId == player.Id && !p.IsMortgaged && p.Houses == 5 && p.BuildingType == Tier5BuildingType.Headquarters);
        if (hqCount > 0)
            rate -= Math.Min(6, hqCount * 2);
        return Math.Max(1, rate);
    }

    public static string GetTier5BuildingLabel(Tier5BuildingType type) => type switch
    {
        Tier5BuildingType.Mall => "TT Thương Mại",
        Tier5BuildingType.Park => "Công Viên",
        Tier5BuildingType.OfficeTower => "Tháp Văn Phòng",
        Tier5BuildingType.Entertainment => "TT Giải Trí",
        Tier5BuildingType.Headquarters => "Trụ Sở Tài Chính",
        _ => "Khách Sạn"
    };

    public static string GetTier5BuildingDesc(Tier5BuildingType type) => type switch
    {
        Tier5BuildingType.Mall => "Thuê 80% · +300K hoa hồng mỗi lượt khách",
        Tier5BuildingType.Park => "Thuê 65% · +25% thuê các ô cùng bộ",
        Tier5BuildingType.OfficeTower => "Thuê 75% · +350K mỗi khi qua Xuất Phát",
        Tier5BuildingType.Entertainment => "Thuê 85% · Kháng suy thoái, +30% đổ đôi",
        Tier5BuildingType.Headquarters => "Thuê 85% · Chặn cổ phần cả bộ, -2% lãi vay",
        _ => "Thuê 100% tối đa (chuẩn cổ điển)"
    };

    // ---------- Buying & Auction ----------

    public bool BuyPendingProperty()
    {
        if (State.Phase != TurnPhase.AwaitingBuyDecision || State.PendingBuyTileIndex < 0) return false;
        var player = State.CurrentPlayer;
        var tile = State.Tiles[State.PendingBuyTileIndex];
        var prop = State.Properties[tile.Index];
        if (prop.OwnerId is not null || player.IsInDebt || player.Money < tile.Price) return false;

        PayToBank(player, tile.Price, asTaxOrPenalty: false);
        prop.OwnerId = player.Id;
        ReleaseInsuranceOnPurchase(tile.Index);
        player.Stats.PropertiesBought++;
        State.PendingBuyTileIndex = -1;
        Emit(GameEventType.PropertyBought, $"{player.Name} mua {tile.Name} với giá {tile.Price:N0}K.", player.Id, amount: -tile.Price, tileIndex: tile.Index);
        CheckMonopolyAnnouncement(player, tile);
        State.Phase = TurnPhase.TurnEndReady;
        return true;
    }

    public void DeclinePendingProperty()
    {
        if (State.Phase != TurnPhase.AwaitingBuyDecision || State.PendingBuyTileIndex < 0) return;
        if (!State.Config.EnableAuction)
        {
            SkipPendingProperty();
            return;
        }
        var tileIndex = State.PendingBuyTileIndex;
        State.PendingBuyTileIndex = -1;
        StartAuction(tileIndex);
    }

    public void SkipPendingProperty()
    {
        if (State.Phase != TurnPhase.AwaitingBuyDecision || State.PendingBuyTileIndex < 0) return;
        if (State.Config.EnableAuction)
        {
            DeclinePendingProperty();
            return;
        }
        var tile = State.Tiles[State.PendingBuyTileIndex];
        State.PendingBuyTileIndex = -1;
        Emit(GameEventType.Info, $"{State.CurrentPlayer.Name} bỏ qua không mua {tile.Name}.", State.CurrentPlayer.Id, tileIndex: tile.Index);
        State.Phase = TurnPhase.TurnEndReady;
    }

    // ---------- Land Insurance (Real-time Progressive Reservation) ----------

    /// <summary>Cumulative progressive percentage: 1m=15%, 2m=35%, 3m=60%, 4m=90%, 5m=125%.</summary>
    public static int GetLandInsuranceTotalPercent(int totalMinutes)
    {
        var m = Math.Clamp(totalMinutes, 0, GameConfig.MaxLandInsuranceMinutes);
        return (5 * m * (m + 5)) / 2;
    }

    public int GetConfiguredInsuranceTotalPercent(int totalMinutes)
    {
        var minutes = Math.Clamp(totalMinutes, 0, State.Config.InsuranceMaxMinutes);
        return State.Config.InsuranceFirstMinutePercent * minutes
            + State.Config.InsuranceAdditionalMinuteStepPercent * minutes * (minutes - 1) / 2;
    }

    public int GetActiveInsuranceCount(string playerId, int? excludeTileIndex = null)
        => State.Properties.Values.Count(p =>
            p.IsInsured && p.InsuredByPlayerId == playerId
            && (!excludeTileIndex.HasValue || p.TileIndex != excludeTileIndex.Value));

    public double GetLandInsuranceQuantityMultiplier(string playerId, int tileIndex)
        => 1.0 + State.Config.InsuranceQuantitySurchargePercent / 100.0 * GetActiveInsuranceCount(playerId, excludeTileIndex: tileIndex);

    public int GetLandInsuranceCost(int tileIndex, int addMinutes, string? playerId = null)
    {
        if (addMinutes <= 0 || !State.Properties.TryGetValue(tileIndex, out var prop)) return 0;
        var tile = State.Tiles[tileIndex];
        var currentMinutes = prop.IsInsured ? (int)Math.Ceiling(prop.InsuranceSecondsRemaining / 60.0) : 0;
        var targetMinutes = (int)Math.Min(State.Config.InsuranceMaxMinutes, (long)currentMinutes + addMinutes);
        if (targetMinutes <= currentMinutes) return 0;
        var deltaPct = GetConfiguredInsuranceTotalPercent(targetMinutes) - GetConfiguredInsuranceTotalPercent(currentMinutes);
        var cost = tile.Price * (deltaPct / 100.0);
        if (!string.IsNullOrEmpty(playerId))
            cost *= GetLandInsuranceQuantityMultiplier(playerId, tileIndex);
        if (State.ActiveMarketEvent?.Type == MarketEventType.LiquidityCrisis)
            cost *= 0.80;
        return (int)Math.Clamp(Math.Round(cost), 0, int.MaxValue);
    }

    public bool CanBuyOrExtendLandInsurance(string playerId, int tileIndex, int addMinutes, out string reason)
    {
        reason = string.Empty;
        if (!State.Config.EnableLandInsurance)
        {
            reason = "Tính năng bảo hiểm đất đang tắt.";
            return false;
        }
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt || player.IsInDebt)
        {
            reason = "Không đủ điều kiện mua bảo hiểm.";
            return false;
        }
        if (addMinutes <= 0)
        {
            reason = "Thời gian không hợp lệ.";
            return false;
        }
        if (State.Config.RequireFirstLapToBuy && player.LapsCompleted <= 0)
        {
            reason = "Cần đi hết vòng đầu mới được mua bảo hiểm.";
            return false;
        }
        if (!State.Properties.TryGetValue(tileIndex, out var prop))
        {
            reason = "Ô này không thể mua bảo hiểm.";
            return false;
        }
        if (prop.OwnerId is not null)
        {
            reason = "Ô đất đã có chủ sở hữu.";
            return false;
        }
        if (prop.IsInsured && prop.InsuredByPlayerId != playerId)
        {
            reason = "Ô đất đang được người chơi khác bảo hiểm.";
            return false;
        }
        var currentMinutes = prop.IsInsured ? (int)Math.Ceiling(prop.InsuranceSecondsRemaining / 60.0) : 0;
        if ((long)currentMinutes + addMinutes > State.Config.InsuranceMaxMinutes)
        {
            reason = $"Tối đa {State.Config.InsuranceMaxMinutes} phút bảo hiểm.";
            return false;
        }
        var cost = GetLandInsuranceCost(tileIndex, addMinutes, playerId);
        if (cost <= 0 || player.Money < cost)
        {
            reason = $"Cần {cost:N0}K để mua bảo hiểm.";
            return false;
        }
        return true;
    }

    public bool BuyOrExtendLandInsurance(string playerId, int tileIndex, int addMinutes)
    {
        if (!CanBuyOrExtendLandInsurance(playerId, tileIndex, addMinutes, out _)) return false;
        var player = GetPlayer(playerId)!;
        var tile = State.Tiles[tileIndex];
        var prop = State.Properties[tileIndex];
        var isExtend = prop.IsInsured && prop.InsuredByPlayerId == playerId;
        var cost = GetLandInsuranceCost(tileIndex, addMinutes, playerId);

        PayToBank(player, cost, asTaxOrPenalty: false);
        prop.InsuredByPlayerId = playerId;
        prop.InsuranceSecondsRemaining = Math.Min(
            State.Config.InsuranceMaxMinutes * 60,
            (prop.IsInsured ? prop.InsuranceSecondsRemaining : 0) + addMinutes * 60);
        player.InsuranceLockedTileIndex = null;

        Emit(
            GameEventType.MoneyChanged,
            isExtend
                ? $"{player.Name} gia hạn bảo hiểm {tile.Name} +{addMinutes} phút (-{cost:N0}K, còn {FormatRemainingTime(prop.InsuranceSecondsRemaining)})."
                : $"{player.Name} mua bảo hiểm {tile.Name} trong {addMinutes} phút (-{cost:N0}K).",
            playerId,
            amount: -cost,
            tileIndex: tileIndex);
        return true;
    }

    public bool CancelLandInsurance(string playerId, int tileIndex)
    {
        if (!State.Properties.TryGetValue(tileIndex, out var prop)) return false;
        if (!prop.IsInsured || prop.InsuredByPlayerId != playerId) return false;
        var player = GetPlayer(playerId);
        var tile = State.Tiles[tileIndex];
        prop.InsuredByPlayerId = null;
        prop.InsuranceSecondsRemaining = 0;
        if (player is not null && player.InsuranceLockedTileIndex == tileIndex)
            player.InsuranceLockedTileIndex = null;
        Emit(GameEventType.Info, $"{player?.Name ?? "Người chơi"} hủy bảo hiểm {tile.Name} (không hoàn phí).", playerId, tileIndex: tileIndex);
        return true;
    }

    public bool TickLandInsurance(int elapsedSeconds)
    {
        if (elapsedSeconds <= 0 || State.Phase == TurnPhase.GameOver) return false;
        var anyChanged = false;
        foreach (var prop in State.Properties.Values)
        {
            if (string.IsNullOrEmpty(prop.InsuredByPlayerId) || prop.InsuranceSecondsRemaining <= 0) continue;
            prop.InsuranceSecondsRemaining = Math.Max(0, prop.InsuranceSecondsRemaining - elapsedSeconds);
            anyChanged = true;
            if (prop.InsuranceSecondsRemaining == 0)
            {
                var insurer = GetPlayer(prop.InsuredByPlayerId);
                var tile = State.Tiles[prop.TileIndex];
                prop.InsuredByPlayerId = null;
                Emit(GameEventType.Info, $"Bảo hiểm {tile.Name} của {insurer?.Name ?? "người chơi"} đã hết hạn.", insurer?.Id, tileIndex: tile.Index);
            }
        }
        return anyChanged;
    }

    private void ReleaseInsuranceOnPurchase(int tileIndex)
    {
        if (State.Properties.TryGetValue(tileIndex, out var prop))
        {
            prop.InsuredByPlayerId = null;
            prop.InsuranceSecondsRemaining = 0;
        }
        foreach (var pl in State.Players)
        {
            if (pl.InsuranceLockedTileIndex == tileIndex)
                pl.InsuranceLockedTileIndex = null;
        }
    }

    private void ClearPlayerInsurance(string playerId)
    {
        var player = GetPlayer(playerId);
        if (player is not null) player.InsuranceLockedTileIndex = null;
        foreach (var prop in State.Properties.Values.Where(p => p.ShareholderPlayerId == playerId))
            prop.ShareholderPlayerId = null;
        foreach (var prop in State.Properties.Values.Where(p => p.InsuredByPlayerId == playerId))
        {
            prop.InsuredByPlayerId = null;
            prop.InsuranceSecondsRemaining = 0;
        }
    }

    public static string FormatRemainingTime(int seconds)
    {
        var s = Math.Max(0, seconds);
        return $"{s / 60}:{s % 60:D2}";
    }

    // ---------- Property Shares (25% Rival Stake) ----------

    public int GetShareBuyPrice(int tileIndex)
    {
        var tile = State.Tiles[tileIndex];
        var pct = (State.ActiveMarketEvent?.Type == MarketEventType.CreditCrunch ? State.Config.ShareCreditCrunchPricePercent : State.Config.ShareBuyPricePercent) / 100.0;
        return (int)Math.Round(tile.Price * pct);
    }

    public int GetShareBuybackPrice(int tileIndex)
        => (int)Math.Round(State.Tiles[tileIndex].Price * (State.Config.ShareBuybackPricePercent / 100.0));

    public bool CanBuyPropertyShare(string playerId, int tileIndex, out string reason)
    {
        reason = string.Empty;
        if (!State.Config.EnablePropertyShares)
        {
            reason = "Tính năng cổ phần đang tắt.";
            return false;
        }
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt || player.IsInDebt)
        {
            reason = "Không đủ điều kiện đầu tư cổ phần.";
            return false;
        }
        if (!State.Properties.TryGetValue(tileIndex, out var prop))
        {
            reason = "Ô này không thể đầu tư cổ phần.";
            return false;
        }
        var tile = State.Tiles[tileIndex];
        if (tile.Type != TileType.Property || prop.OwnerId is null || prop.OwnerId == playerId || prop.IsMortgaged)
        {
            reason = "Chỉ mua cổ phần trên đất thường của đối thủ chưa thế chấp.";
            return false;
        }
        if (!string.IsNullOrEmpty(prop.ShareholderPlayerId))
        {
            reason = "Ô đất đã có cổ đông.";
            return false;
        }
        if (tile.ColorGroupId is not null && GetGroupProperties(tile.ColorGroupId).Any(p => !p.IsMortgaged && p.Houses == 5 && p.BuildingType == Tier5BuildingType.Headquarters))
        {
            reason = "Nhóm màu có Trụ Sở Tài Chính (chặn mua cổ phần).";
            return false;
        }
        if (State.Config.MaxSharesPerPlayer > 0)
        {
            var held = State.Properties.Values.Count(p => p.ShareholderPlayerId == playerId);
            if (held >= State.Config.MaxSharesPerPlayer)
            {
                reason = $"Tối đa {State.Config.MaxSharesPerPlayer} suất cổ phần mỗi người.";
                return false;
            }
        }
        var price = GetShareBuyPrice(tileIndex);
        if (player.Money < price)
        {
            reason = $"Cần {price:N0}K để mua cổ phần {State.Config.ShareStakePercent}%.";
            return false;
        }
        return true;
    }

    public bool BuyPropertyShare(string playerId, int tileIndex)
    {
        if (!CanBuyPropertyShare(playerId, tileIndex, out _)) return false;
        var investor = GetPlayer(playerId)!;
        var prop = State.Properties[tileIndex];
        var owner = GetPlayer(prop.OwnerId);
        if (owner is null || owner.IsBankrupt) return false;
        var tile = State.Tiles[tileIndex];
        var price = GetShareBuyPrice(tileIndex);

        investor.Money -= price;
        owner.Money += price;
        prop.ShareholderPlayerId = investor.Id;
        Emit(GameEventType.MoneyTransfer, $"{investor.Name} mua {State.Config.ShareStakePercent}% cổ phần {tile.Name} của {owner.Name} ({price:N0}K).", investor.Id, owner.Id, price, tileIndex);
        return true;
    }

    public bool CanBuybackPropertyShare(string ownerId, int tileIndex)
    {
        if (!State.Properties.TryGetValue(tileIndex, out var prop)) return false;
        if (prop.OwnerId != ownerId || string.IsNullOrEmpty(prop.ShareholderPlayerId)) return false;
        var owner = GetPlayer(ownerId);
        return owner is not null && !owner.IsBankrupt && owner.Money >= GetShareBuybackPrice(tileIndex);
    }

    public bool BuybackPropertyShare(string ownerId, int tileIndex)
    {
        if (!CanBuybackPropertyShare(ownerId, tileIndex)) return false;
        var owner = GetPlayer(ownerId)!;
        var prop = State.Properties[tileIndex];
        var holder = GetPlayer(prop.ShareholderPlayerId);
        var tile = State.Tiles[tileIndex];
        var price = GetShareBuybackPrice(tileIndex);

        owner.Money -= price;
        if (holder is not null && !holder.IsBankrupt)
            holder.Money += price;
        else
            State.BankMoney += price;
        prop.ShareholderPlayerId = null;
        Emit(GameEventType.MoneyTransfer, $"{owner.Name} mua lại {State.Config.ShareStakePercent}% cổ phần {tile.Name} ({price:N0}K).", owner.Id, holder?.Id, price, tileIndex);
        return true;
    }

    private void StartAuction(int tileIndex)
    {
        var eligible = State.Players
            .Where(p => !p.IsBankrupt && !p.IsInDebt && (!State.Config.RequireFirstLapToBuy || p.LapsCompleted > 0))
            .Select(p => p.Id)
            .ToList();
        if (eligible.Count == 0)
        {
            State.Phase = TurnPhase.TurnEndReady;
            return;
        }

        State.Auction = new AuctionState
        {
            TileIndex = tileIndex,
            HighestBid = 0,
            HighestBidderId = null,
            EligiblePlayerIds = eligible,
            PassedPlayerIds = [],
            CurrentBidderIndex = 0
        };
        State.Phase = TurnPhase.InAuction;
        Emit(GameEventType.AuctionStarted, $"Mở đấu giá {State.Tiles[tileIndex].Name}.", tileIndex: tileIndex);
    }

    public bool PlaceAuctionBid(string playerId, int amount)
    {
        var auction = State.Auction;
        if (State.Phase != TurnPhase.InAuction || auction is null) return false;
        if (auction.CurrentBidderId != playerId) return false;
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt || player.IsInDebt) return false;

        var minBid = GetMinimumAuctionBid();
        if (amount < minBid || amount > player.Money) return false;

        auction.HighestBid = amount;
        auction.HighestBidderId = playerId;
        Emit(GameEventType.Info, $"{player.Name} trả giá {amount:N0}K cho {State.Tiles[auction.TileIndex].Name}.", playerId, amount: amount, tileIndex: auction.TileIndex);
        AdvanceAuctionBidder();
        return true;
    }

    public void PassAuction(string playerId)
    {
        var auction = State.Auction;
        if (State.Phase != TurnPhase.InAuction || auction is null) return;
        if (auction.CurrentBidderId != playerId) return;

        if (!auction.PassedPlayerIds.Contains(playerId))
        {
            auction.PassedPlayerIds.Add(playerId);
            var player = GetPlayer(playerId);
            Emit(GameEventType.Info, $"{player?.Name ?? "Người chơi"} bỏ lượt đấu giá.", playerId, tileIndex: auction.TileIndex);
        }
        AdvanceAuctionBidder();
    }

    private void AdvanceAuctionBidder()
    {
        var auction = State.Auction!;
        var remaining = auction.EligiblePlayerIds.Where(id => !auction.PassedPlayerIds.Contains(id)).ToList();

        if (remaining.Count == 0 || (remaining.Count == 1 && auction.HighestBidderId == remaining[0]))
        {
            FinishAuction();
            return;
        }

        for (var i = 1; i <= auction.EligiblePlayerIds.Count; i++)
        {
            var nextIdx = (auction.CurrentBidderIndex + i) % auction.EligiblePlayerIds.Count;
            var candidate = auction.EligiblePlayerIds[nextIdx];
            if (!auction.PassedPlayerIds.Contains(candidate))
            {
                auction.CurrentBidderIndex = nextIdx;
                return;
            }
        }
        FinishAuction();
    }

    private void FinishAuction()
    {
        var auction = State.Auction!;
        var tile = State.Tiles[auction.TileIndex];

        if (auction.HighestBidderId is not null)
        {
            var winner = GetPlayer(auction.HighestBidderId)!;
            PayToBank(winner, auction.HighestBid, asTaxOrPenalty: false);
            State.Properties[tile.Index].OwnerId = winner.Id;
            ReleaseInsuranceOnPurchase(tile.Index);
            winner.Stats.PropertiesBought++;
            Emit(GameEventType.AuctionEnded, $"{winner.Name} thắng đấu giá {tile.Name} ({auction.HighestBid:N0}K).", winner.Id, amount: -auction.HighestBid, tileIndex: tile.Index);
            CheckMonopolyAnnouncement(winner, tile);
        }
        else
        {
            Emit(GameEventType.AuctionEnded, $"Không ai trả giá cho {tile.Name}.", tileIndex: tile.Index);
        }

        State.Auction = null;
        State.Phase = TurnPhase.TurnEndReady;
    }

    // ---------- Building & Mortgages ----------

    public bool CanBuildHouseIgnoreCash(string playerId, int tileIndex)
    {
        var player = GetPlayer(playerId);
        var tile = State.Tiles[tileIndex];
        var prop = State.Properties[tileIndex];
        if (player is null || player.IsBankrupt || player.IsInDebt) return false;
        if (tile.Type != TileType.Property || tile.ColorGroupId is null) return false;
        if (prop.OwnerId != playerId || prop.IsMortgaged || prop.Houses >= 5) return false;
        if (!OwnsFullColorGroup(playerId, tile.ColorGroupId) || ColorGroupHasMortgage(tile.ColorGroupId)) return false;

        var groupProps = GetGroupProperties(tile.ColorGroupId);
        var minHouses = groupProps.Min(p => p.Houses);
        if (State.Config.EnableEvenBuilding && prop.Houses > minHouses) return false;

        return prop.Houses == 4
            ? State.Config.UnlimitedHotels || State.HotelsRemaining > 0
            : State.Config.UnlimitedHouses || State.HousesRemaining > 0;
    }

    public bool CanBuildHouse(string playerId, int tileIndex)
        => CanBuildHouseIgnoreCash(playerId, tileIndex)
           && GetPlayer(playerId) is { } player
           && player.Money >= GetEffectiveHouseCost(tileIndex);

    public bool BuildHouse(string playerId, int tileIndex, Tier5BuildingType tier5Type = Tier5BuildingType.Hotel)
    {
        if (!CanBuildHouse(playerId, tileIndex)) return false;
        var player = GetPlayer(playerId)!;
        var tile = State.Tiles[tileIndex];
        var prop = State.Properties[tileIndex];
        var buildCost = GetEffectiveHouseCost(tileIndex);

        PayToBank(player, buildCost, asTaxOrPenalty: false);
        if (prop.Houses == 4)
        {
            var chosen = State.Config.EnableTier5SpecialBuildings && tier5Type != Tier5BuildingType.None
                ? tier5Type
                : Tier5BuildingType.Hotel;
            if (!State.Config.UnlimitedHouses) State.HousesRemaining += 4;
            if (!State.Config.UnlimitedHotels) State.HotelsRemaining--;
            prop.Houses = 5;
            prop.BuildingType = chosen;
            Emit(GameEventType.HouseBuilt, $"{player.Name} xây {GetTier5BuildingLabel(chosen)} tại {tile.Name}.", playerId, amount: -buildCost, tileIndex: tileIndex);
        }
        else
        {
            if (!State.Config.UnlimitedHouses) State.HousesRemaining--;
            prop.Houses++;
            Emit(GameEventType.HouseBuilt, $"{player.Name} xây nhà thứ {prop.Houses} tại {tile.Name}.", playerId, amount: -buildCost, tileIndex: tileIndex);
        }
        return true;
    }

    public bool CanSellHouse(string playerId, int tileIndex)
    {
        var tile = State.Tiles[tileIndex];
        var prop = State.Properties[tileIndex];
        if (tile.Type != TileType.Property || tile.ColorGroupId is null) return false;
        if (prop.OwnerId != playerId || prop.Houses <= 0) return false;

        var groupProps = GetGroupProperties(tile.ColorGroupId);
        var maxHouses = groupProps.Max(p => p.Houses);
        if (State.Config.EnableEvenSelling && prop.Houses < maxHouses) return false; // Even selling rule

        return prop.Houses != 5 || State.Config.UnlimitedHouses || State.HousesRemaining >= 4;
    }

    public bool SellHouse(string playerId, int tileIndex)
    {
        if (!CanSellHouse(playerId, tileIndex)) return false;
        var player = GetPlayer(playerId)!;
        var tile = State.Tiles[tileIndex];
        var prop = State.Properties[tileIndex];

        var refund = PayFromBank(player, GetBuildingRefund(tileIndex));
        if (prop.Houses == 5)
        {
            if (!State.Config.UnlimitedHotels) State.HotelsRemaining++;
            if (!State.Config.UnlimitedHouses) State.HousesRemaining -= 4;
            prop.Houses = 4;
            prop.BuildingType = Tier5BuildingType.None;
        }
        else
        {
            if (!State.Config.UnlimitedHouses) State.HousesRemaining++;
            prop.Houses--;
        }
        Emit(GameEventType.HouseSold, $"{player.Name} bán nhà tại {tile.Name} (+{refund:N0}K).", playerId, amount: refund, tileIndex: tileIndex);
        CheckDebtClearedOrRecovered(player);
        return true;
    }

    public bool CanMortgage(string playerId, int tileIndex)
    {
        var tile = State.Tiles[tileIndex];
        if (!tile.IsOwnable) return false;
        var prop = State.Properties[tileIndex];
        if (prop.OwnerId != playerId || prop.IsMortgaged || prop.Houses > 0) return false;
        if (tile.ColorGroupId is not null && GetGroupProperties(tile.ColorGroupId).Any(p => p.Houses > 0))
            return false;
        return true;
    }

    public bool MortgageProperty(string playerId, int tileIndex)
    {
        if (!CanMortgage(playerId, tileIndex)) return false;
        var player = GetPlayer(playerId)!;
        var tile = State.Tiles[tileIndex];
        var prop = State.Properties[tileIndex];

        prop.IsMortgaged = true;
        var received = PayFromBank(player, GetMortgageValue(tileIndex));
        Emit(GameEventType.Mortgaged, $"{player.Name} thế chấp {tile.Name} (+{received:N0}K).", playerId, amount: received, tileIndex: tileIndex);
        CheckDebtClearedOrRecovered(player);
        return true;
    }

    public bool UnmortgageProperty(string playerId, int tileIndex)
    {
        var player = GetPlayer(playerId);
        var tile = State.Tiles[tileIndex];
        if (player is null || !tile.IsOwnable) return false;
        var prop = State.Properties[tileIndex];
        if (prop.OwnerId != playerId || !prop.IsMortgaged) return false;
        var unmortgageCost = GetEffectiveUnmortgageCost(tileIndex);
        if (player.Money < unmortgageCost) return false;

        PayToBank(player, unmortgageCost, asTaxOrPenalty: false);
        prop.IsMortgaged = false;
        Emit(GameEventType.Mortgaged, $"{player.Name} chuộc lại {tile.Name} (-{unmortgageCost:N0}K).", playerId, amount: -unmortgageCost, tileIndex: tileIndex);
        return true;
    }

    // ---------- Cards ----------

    private void DrawCard(PlayerState player, CardDeckType deckType)
    {
        var deck = deckType == CardDeckType.Chance ? State.ChanceDeck : State.CommunityChestDeck;
        if (deck.Count == 0)
        {
            State.Phase = TurnPhase.TurnEndReady;
            return;
        }

        var card = deck[0];
        deck.RemoveAt(0);
        if (card.Effect != CardEffectType.GetOutOfJail)
            deck.Add(card);

        State.DrawnCard = card;
        State.Phase = TurnPhase.AwaitingCardAck;
        Emit(GameEventType.CardDrawn, $"{player.Name} rút thẻ {(deckType == CardDeckType.Chance ? "Cơ Hội" : "Khí Vận")}: {card.Title}.", player.Id);
    }

    public void AcknowledgeDrawnCard()
    {
        if (State.Phase != TurnPhase.AwaitingCardAck || State.DrawnCard is null) return;
        var card = State.DrawnCard;
        var player = State.CurrentPlayer;
        State.DrawnCard = null;
        State.Phase = TurnPhase.TurnEndReady;

        ApplyCardEffect(player, card);
    }

    private void ApplyCardEffect(PlayerState player, CardDefinition card)
    {
        switch (card.Effect)
        {
            case CardEffectType.AddMoney:
                var gained = PayFromBank(player, card.Amount);
                Emit(GameEventType.MoneyChanged, $"{player.Name} nhận {gained:N0}K từ thẻ {card.Title}.", player.Id, amount: gained);
                CheckDebtClearedOrRecovered(player);
                break;

            case CardEffectType.PayMoney:
                ChargePlayer(player, card.Amount, null, isTaxOrPenalty: true, $"{player.Name} nộp {card.Amount:N0}K ({card.Title}).");
                break;

            case CardEffectType.GetOutOfJail:
                player.GetOutOfJailCards.Add(card);
                Emit(GameEventType.Info, $"{player.Name} giữ Thẻ Ra Tù Miễn Phí.", player.Id);
                break;

            case CardEffectType.GoToJail:
                SendToJail(player, card.Title);
                break;

            case CardEffectType.MoveToTile:
                var target = ResolveCardTargetIndex(card);
                MovePlayerToTile(player, target, card.GrantGoBonus);
                ResolveCurrentTile(player);
                break;

            case CardEffectType.MoveToNearestType when card.NearestTileType.HasValue:
                var nearest = FindNearestTileIndex(player.Position, card.NearestTileType.Value);
                MovePlayerToTile(player, nearest, card.GrantGoBonus);
                ResolveCurrentTile(player);
                break;

            case CardEffectType.MoveRelative:
                if (card.SecondaryAmount < 0)
                    ChargePlayer(player, -card.SecondaryAmount, null, isTaxOrPenalty: true, $"{player.Name} chi {-card.SecondaryAmount:N0}K ({card.Title}).");
                if (!player.IsBankrupt)
                {
                    MovePlayerBySteps(player, card.Amount, card.GrantGoBonus);
                    ResolveCurrentTile(player);
                }
                break;

            case CardEffectType.PayPerBuilding:
                var (houses, hotels) = CountBuildings(player.Id);
                var totalFee = houses * card.Amount + hotels * card.SecondaryAmount;
                if (totalFee > 0)
                    ChargePlayer(player, totalFee, null, isTaxOrPenalty: true, $"{player.Name} nộp {totalFee:N0}K bảo trì ({houses} nhà, {hotels} khách sạn).");
                break;

            case CardEffectType.CollectFromEachPlayer:
                foreach (var other in State.Players.Where(p => !p.IsBankrupt && p.Id != player.Id).ToList())
                {
                    other.Money -= card.Amount;
                    player.Money += card.Amount;
                    Emit(GameEventType.MoneyTransfer, $"{other.Name} gửi {card.Amount:N0}K cho {player.Name}.", other.Id, player.Id, card.Amount);
                    EvaluatePostCharge(other, player.Id);
                }
                CheckDebtClearedOrRecovered(player);
                break;

            case CardEffectType.PayEachPlayer:
                var others = State.Players.Where(p => !p.IsBankrupt && p.Id != player.Id).ToList();
                var totalPay = others.Count * card.Amount;
                foreach (var other in others)
                {
                    other.Money += card.Amount;
                    Emit(GameEventType.MoneyTransfer, $"{player.Name} trả {card.Amount:N0}K cho {other.Name}.", player.Id, other.Id, card.Amount);
                }
                player.Money -= totalPay;
                EvaluatePostCharge(player, others.FirstOrDefault()?.Id);
                break;

            case CardEffectType.CollectPerOwnedProperty:
                var propCount = State.Properties.Values.Count(p => p.OwnerId == player.Id);
                var bonus = PayFromBank(player, propCount * card.Amount);
                if (bonus > 0)
                    Emit(GameEventType.MoneyChanged, $"{player.Name} nhận {bonus:N0}K từ {propCount} bất động sản.", player.Id, amount: bonus);
                CheckDebtClearedOrRecovered(player);
                break;

            case CardEffectType.RichestPlayerPays:
                var richest = State.Players
                    .Where(p => !p.IsBankrupt && p.Id != player.Id)
                    .OrderByDescending(p => p.Money)
                    .FirstOrDefault();
                if (richest is not null)
                {
                    var gift = Math.Min(card.Amount, Math.Max(0, richest.Money));
                    richest.Money -= gift;
                    player.Money += gift;
                    Emit(GameEventType.MoneyTransfer, $"{richest.Name} tài trợ {gift:N0}K cho {player.Name}.", richest.Id, player.Id, gift);
                    CheckDebtClearedOrRecovered(player);
                }
                break;
        }
    }

    // ---------- Trading & Bailout ----------

    public bool ProposeTrade(TradeOffer offer)
    {
        if (State.PendingTrade is not null) return false;
        var from = GetPlayer(offer.FromPlayerId);
        var to = GetPlayer(offer.ToPlayerId);
        if (from is null || to is null || from.IsBankrupt || to.IsBankrupt || from.Id == to.Id) return false;
        if (!ValidateTradeOffer(offer, from, to)) return false;

        State.PendingTrade = offer;
        var bailNote = offer.IncludesBailout ? $" kèm bảo lãnh {State.Config.JailBail:N0}K" : offer.RequestsBailout ? $" (kêu gọi bảo lãnh {State.Config.JailBail:N0}K)" : "";
        Emit(GameEventType.Info, $"{from.Name} gửi đề nghị giao dịch{bailNote} tới {to.Name}.", from.Id, to.Id);
        return true;
    }

    public bool AcceptTrade()
    {
        var offer = State.PendingTrade;
        if (offer is null) return false;
        var from = GetPlayer(offer.FromPlayerId);
        var to = GetPlayer(offer.ToPlayerId);
        if (from is null || to is null || !ValidateTradeOffer(offer, from, to))
        {
            State.PendingTrade = null;
            return false;
        }

        from.Money -= offer.CashOffered;
        to.Money += offer.CashOffered;
        to.Money -= offer.CashRequested;
        from.Money += offer.CashRequested;

        foreach (var idx in offer.PropertiesOffered) State.Properties[idx].OwnerId = to.Id;
        foreach (var idx in offer.PropertiesRequested) State.Properties[idx].OwnerId = from.Id;

        TransferJailCards(from, to, offer.JailCardsOffered);
        TransferJailCards(to, from, offer.JailCardsRequested);

        foreach (var idx in offer.SharesOffered)
        {
            var sp = State.Properties[idx];
            sp.ShareholderPlayerId = sp.OwnerId == to.Id ? null : to.Id;
        }
        foreach (var idx in offer.SharesRequested)
        {
            var sp = State.Properties[idx];
            sp.ShareholderPlayerId = sp.OwnerId == from.Id ? null : from.Id;
        }

        if (offer.RentDiscountPercentOffered > 0 && offer.RentDiscountUsesOffered > 0)
        {
            State.ActiveRentConcessions.Add(new RentConcessionContract
            {
                LandlordId = from.Id,
                BeneficiaryId = to.Id,
                DiscountPercent = offer.RentDiscountPercentOffered,
                RemainingUses = offer.RentDiscountUsesOffered
            });
        }
        if (offer.RentDiscountPercentRequested > 0 && offer.RentDiscountUsesRequested > 0)
        {
            State.ActiveRentConcessions.Add(new RentConcessionContract
            {
                LandlordId = to.Id,
                BeneficiaryId = from.Id,
                DiscountPercent = offer.RentDiscountPercentRequested,
                RemainingUses = offer.RentDiscountUsesRequested
            });
        }

        if (offer.DeferredCashOffered > 0)
        {
            State.ActiveDeferredPayments.Add(new DeferredPaymentContract
            {
                PayerId = from.Id,
                ReceiverId = to.Id,
                Amount = offer.DeferredCashOffered
            });
        }
        if (offer.DeferredCashRequested > 0)
        {
            State.ActiveDeferredPayments.Add(new DeferredPaymentContract
            {
                PayerId = to.Id,
                ReceiverId = from.Id,
                Amount = offer.DeferredCashRequested
            });
        }

        if (offer.IncludesBailout && to.InJail)
        {
            PayToBank(from, State.Config.JailBail, asTaxOrPenalty: false);
            ReleaseFromJail(to, $"{from.Name} bảo lãnh {State.Config.JailBail}K cho {to.Name} ra tù.");
        }
        else if (offer.RequestsBailout && from.InJail)
        {
            PayToBank(to, State.Config.JailBail, asTaxOrPenalty: false);
            ReleaseFromJail(from, $"{to.Name} chấp nhận bảo lãnh {State.Config.JailBail}K cho {from.Name} ra tù.");
        }

        State.PendingTrade = null;
        Emit(GameEventType.TradeCompleted, $"Giao dịch giữa {from.Name} và {to.Name} hoàn tất.", from.Id, to.Id);
        CheckDebtClearedOrRecovered(from);
        CheckDebtClearedOrRecovered(to);
        return true;
    }

    public void RejectTrade()
    {
        if (State.PendingTrade is null) return;
        var key = $"{State.PendingTrade.FromPlayerId}->{State.PendingTrade.ToPlayerId}";
        State.TradeRejectCooldownRound[key] = State.RoundNumber + 3;
        Emit(GameEventType.Info, "Đề nghị giao dịch đã bị từ chối.");
        State.PendingTrade = null;
    }

    private static bool IsValidRentConcession(int percent, int uses)
    {
        if (percent == 0 && uses == 0) return true;
        return percent is 25 or 50 or 100 && uses is 1 or 2 or 3 or 5;
    }

    private bool ValidateTradeOffer(TradeOffer offer, PlayerState from, PlayerState to)
    {
        if (!State.Config.EnableAdvancedTrades &&
            (offer.IncludesBailout || offer.RequestsBailout
             || offer.RentDiscountPercentOffered != 0 || offer.RentDiscountUsesOffered != 0
             || offer.RentDiscountPercentRequested != 0 || offer.RentDiscountUsesRequested != 0
             || offer.DeferredCashOffered != 0 || offer.DeferredCashRequested != 0
             || offer.SharesOffered.Count > 0 || offer.SharesRequested.Count > 0)) return false;
        if (offer.IncludesBailout && offer.RequestsBailout) return false;
        if (!IsValidRentConcession(offer.RentDiscountPercentOffered, offer.RentDiscountUsesOffered)) return false;
        if (!IsValidRentConcession(offer.RentDiscountPercentRequested, offer.RentDiscountUsesRequested)) return false;
        if (offer.DeferredCashOffered is < 0 or > 5_000 || offer.DeferredCashRequested is < 0 or > 5_000) return false;

        if (offer.SharesOffered.Count > 0 || offer.SharesRequested.Count > 0)
        {
            if (!State.Config.EnablePropertyShares) return false;
            if (offer.SharesOffered.Distinct().Count() != offer.SharesOffered.Count) return false;
            if (offer.SharesRequested.Distinct().Count() != offer.SharesRequested.Count) return false;
            if (offer.SharesOffered.Any(i => !State.Properties.TryGetValue(i, out var p) || p.ShareholderPlayerId != from.Id)) return false;
            if (offer.SharesRequested.Any(i => !State.Properties.TryGetValue(i, out var p) || p.ShareholderPlayerId != to.Id)) return false;

            if (State.Config.MaxSharesPerPlayer > 0)
            {
                var toHeld = State.Properties.Values.Count(p => p.ShareholderPlayerId == to.Id);
                var toNew = offer.SharesOffered.Count(i => State.Properties[i].OwnerId != to.Id);
                if (toHeld - offer.SharesRequested.Count + toNew > State.Config.MaxSharesPerPlayer) return false;

                var fromHeld = State.Properties.Values.Count(p => p.ShareholderPlayerId == from.Id);
                var fromNew = offer.SharesRequested.Count(i => State.Properties[i].OwnerId != from.Id);
                if (fromHeld - offer.SharesOffered.Count + fromNew > State.Config.MaxSharesPerPlayer) return false;
            }
        }

        var fromBailCost = 0;
        var toBailCost = 0;
        if (offer.IncludesBailout)
        {
            if (!to.InJail || from.InJail || from.Position != State.JailIndex) return false;
            fromBailCost = State.Config.JailBail;
        }
        else if (offer.RequestsBailout)
        {
            if (!from.InJail || to.InJail) return false;
            if (offer.CashRequested > 0
                || offer.PropertiesRequested.Count > 0
                || offer.JailCardsRequested > 0
                || offer.RentDiscountPercentRequested > 0
                || offer.RentDiscountUsesRequested > 0
                || offer.DeferredCashRequested > 0
                || offer.SharesRequested.Count > 0)
                return false;
            toBailCost = State.Config.JailBail;
        }

        if (offer.CashOffered < 0 || offer.CashRequested < 0) return false;
        var hasSubstantiveItem = offer.IncludesBailout
            || offer.RequestsBailout
            || offer.PropertiesOffered.Count > 0
            || offer.PropertiesRequested.Count > 0
            || offer.JailCardsOffered > 0
            || offer.JailCardsRequested > 0
            || offer.RentDiscountPercentOffered > 0
            || offer.RentDiscountPercentRequested > 0
            || offer.DeferredCashOffered > 0
            || offer.DeferredCashRequested > 0
            || offer.SharesOffered.Count > 0
            || offer.SharesRequested.Count > 0;
        if (!hasSubstantiveItem) return false;
        if (from.Money < (long)offer.CashOffered + fromBailCost || to.Money < (long)offer.CashRequested + toBailCost) return false;
        if (from.GetOutOfJailCards.Count < offer.JailCardsOffered || to.GetOutOfJailCards.Count < offer.JailCardsRequested) return false;
        if (offer.PropertiesOffered.Any(i => !IsTradeableProperty(from.Id, i))) return false;
        if (offer.PropertiesRequested.Any(i => !IsTradeableProperty(to.Id, i))) return false;
        return true;
    }

    // ---------- Banking (Savings, Conditional Loans & P2P Player Loans) ----------

    public int GetMaxLoanAllowed(string playerId)
    {
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt || !State.Config.EnableBanking) return 0;
        var ownedValue = State.Properties.Values
            .Where(p => p.OwnerId == playerId)
            .Sum(p => State.Tiles[p.TileIndex].Price);
        if (ownedValue <= 0) return 0;
        return (int)Math.Min(State.Config.MaxLoanCap, (long)ownedValue * State.Config.LoanCollateralPercent / 100);
    }

    public int GetRemainingLoanRoom(string playerId)
    {
        var player = GetPlayer(playerId);
        if (player is null) return 0;
        return Math.Max(0, GetMaxLoanAllowed(playerId) - player.BankLoan);
    }

    public bool DepositToBank(string playerId, int amount)
    {
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt || !State.Config.EnableBanking) return false;
        if (!State.Config.AllowFirstLapDeposits && player.LapsCompleted <= 0) return false;
        if (amount <= 0 || player.Money < amount) return false;

        player.Money -= amount;
        player.BankDeposit += amount;
        State.BankMoney += amount;
        Emit(GameEventType.MoneyChanged, $"{player.Name} gửi tiết kiệm {amount:N0}K vào Ngân hàng.", player.Id, amount: -amount);
        return true;
    }

    public bool WithdrawFromBank(string playerId, int amount)
    {
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt || !State.Config.EnableBanking) return false;
        if (amount <= 0 || player.BankDeposit < amount) return false;

        var paid = PayFromBank(player, amount);
        if (paid <= 0)
        {
            Emit(GameEventType.Info, "Ngân hàng hết tiền mặt, tiền gửi của bạn được giữ nguyên.", player.Id);
            return false;
        }
        player.BankDeposit -= paid;
        Emit(GameEventType.MoneyChanged, $"{player.Name} rút tiết kiệm {paid:N0}K từ Ngân hàng.", player.Id, amount: paid);
        CheckDebtClearedOrRecovered(player);
        return true;
    }

    public bool TakeBankLoan(string playerId, int amount)
    {
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt || !State.Config.EnableBanking) return false;
        if (amount <= 0 || amount > GetRemainingLoanRoom(playerId)) return false;

        var received = PayFromBank(player, amount);
        if (received <= 0) return false;
        player.BankLoan += received;
        Emit(GameEventType.MoneyChanged, $"{player.Name} vay Ngân hàng {received:N0}K (lãi {State.Config.LoanInterestRatePercent}%/vòng).", player.Id, amount: received);
        CheckDebtClearedOrRecovered(player);
        return true;
    }

    public bool RepayBankLoan(string playerId, int amount)
    {
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt || amount <= 0 || player.BankLoan <= 0) return false;
        var pay = Math.Min(amount, player.BankLoan);
        if (player.Money < pay) return false;

        player.Money -= pay;
        player.BankLoan -= pay;
        if (player.BankLoan <= 0) player.LoanLapsHeld = 0;
        State.BankMoney += pay;
        Emit(GameEventType.MoneyChanged, $"{player.Name} trả gốc vay Ngân hàng {pay:N0}K.", player.Id, amount: -pay);
        return true;
    }

    public bool ProposePlayerLoan(string borrowerId, string lenderId, int principal, int interestRatePercent)
    {
        if (!State.Config.EnablePlayerLoans) return false;
        if (State.PendingLoanRequest is not null) return false;
        var borrower = GetPlayer(borrowerId);
        var lender = GetPlayer(lenderId);
        if (borrower is null || lender is null || borrower.IsBankrupt || lender.IsBankrupt || borrowerId == lenderId) return false;
        if (principal <= 0 || interestRatePercent < 0 || interestRatePercent > 25 || lender.Money < principal) return false;

        State.PendingLoanRequest = new PlayerLoan
        {
            BorrowerId = borrowerId,
            LenderId = lenderId,
            Principal = principal,
            InterestRatePercent = interestRatePercent
        };
        Emit(GameEventType.Info, $"{borrower.Name} đề nghị vay {principal:N0}K từ {lender.Name} (lãi {interestRatePercent}%/vòng).", borrowerId, lenderId);
        return true;
    }

    public bool AcceptPlayerLoan()
    {
        var req = State.PendingLoanRequest;
        if (req is null) return false;
        if (!State.Config.EnablePlayerLoans)
        {
            State.PendingLoanRequest = null;
            return false;
        }
        var borrower = GetPlayer(req.BorrowerId);
        var lender = GetPlayer(req.LenderId);
        if (borrower is null || lender is null || borrower.IsBankrupt || lender.IsBankrupt || lender.Money < req.Principal)
        {
            State.PendingLoanRequest = null;
            return false;
        }

        lender.Money -= req.Principal;
        borrower.Money += req.Principal;
        State.ActivePlayerLoans.Add(req);
        State.PendingLoanRequest = null;
        Emit(GameEventType.MoneyTransfer, $"{lender.Name} cho {borrower.Name} vay {req.Principal:N0}K (lãi {req.InterestRatePercent}%/vòng).", lender.Id, borrower.Id, req.Principal);
        CheckDebtClearedOrRecovered(borrower);
        return true;
    }

    public void RejectPlayerLoan()
    {
        if (State.PendingLoanRequest is null) return;
        Emit(GameEventType.Info, "Đề nghị vay tiền đã bị từ chối.");
        State.PendingLoanRequest = null;
    }

    public bool RepayPlayerLoan(string loanId, int amount)
    {
        var loan = State.ActivePlayerLoans.FirstOrDefault(l => l.Id == loanId);
        if (loan is null || amount <= 0) return false;
        var borrower = GetPlayer(loan.BorrowerId);
        var lender = GetPlayer(loan.LenderId);
        if (borrower is null || lender is null || borrower.IsBankrupt) return false;

        var pay = Math.Min(amount, loan.Principal);
        if (borrower.Money < pay) return false;

        borrower.Money -= pay;
        lender.Money += pay;
        loan.Principal -= pay;
        if (loan.Principal <= 0) State.ActivePlayerLoans.Remove(loan);
        Emit(GameEventType.MoneyTransfer, $"{borrower.Name} trả gốc vay {pay:N0}K cho {lender.Name}.", borrower.Id, lender.Id, pay);
        return true;
    }

    private void ProcessLapBanking(PlayerState player)
    {
        var officeCount = State.Properties.Values.Count(p =>
            p.OwnerId == player.Id && !p.IsMortgaged && p.Houses == 5 && p.BuildingType == Tier5BuildingType.OfficeTower);
        if (officeCount > 0)
        {
            var officeIncome = PayFromBank(player, officeCount * 350);
            if (officeIncome > 0)
                Emit(GameEventType.MoneyChanged, $"{player.Name} thu +{officeIncome:N0}K từ {officeCount} Tháp Văn Phòng.", player.Id, amount: officeIncome);
        }

        if (State.Config.EnableBanking)
        {
            var depRate = GetEffectiveDepositRatePercent();
            if (player.BankDeposit > 0 && depRate > 0)
            {
                var interest = (int)Math.Round(player.BankDeposit * (depRate / 100.0));
                if (interest > 0)
                {
                    var paid = State.Config.UnlimitedBankMoney ? interest : Math.Min(interest, Math.Max(0, State.BankMoney));
                    if (!State.Config.UnlimitedBankMoney) State.BankMoney -= paid;
                    player.BankDeposit += paid;
                    player.TotalDepositInterestEarned += paid;
                    Emit(GameEventType.MoneyChanged, $"{player.Name} nhận lãi tiết kiệm (+{paid:N0}K cộng vào sổ gửi).", player.Id, amount: paid);
                }
            }

            if (player.BankLoan > 0)
            {
                var loanRate = GetEffectiveLoanRatePercent(player);
                if (loanRate > 0)
                {
                    var interest = (int)Math.Round(player.BankLoan * (loanRate / 100.0));
                    if (interest > 0)
                    {
                        player.Money -= interest;
                        State.BankMoney += interest;
                        Emit(GameEventType.MoneyChanged, $"{player.Name} trả lãi vay Ngân hàng (-{interest:N0}K, {loanRate}%/vòng).", player.Id, amount: -interest);
                    }
                }
                if (State.Config.EnableProgressiveLoanRate)
                    player.LoanLapsHeld++;
            }
        }

        foreach (var loan in State.ActivePlayerLoans.Where(l => l.BorrowerId == player.Id).ToList())
        {
            var lender = GetPlayer(loan.LenderId);
            if (lender is null || lender.IsBankrupt)
            {
                State.ActivePlayerLoans.Remove(loan);
                continue;
            }
            var interest = (int)Math.Round(loan.Principal * (loan.InterestRatePercent / 100.0));
            if (interest > 0)
            {
                player.Money -= interest;
                lender.Money += interest;
                Emit(GameEventType.MoneyTransfer, $"{player.Name} trả lãi vay {interest:N0}K cho {lender.Name}.", player.Id, lender.Id, interest);
            }
        }

        foreach (var deferred in State.ActiveDeferredPayments.Where(d => d.PayerId == player.Id).ToList())
        {
            State.ActiveDeferredPayments.Remove(deferred);
            var receiver = GetPlayer(deferred.ReceiverId);
            if (receiver is null || receiver.IsBankrupt || deferred.Amount <= 0) continue;
            player.Money -= deferred.Amount;
            receiver.Money += deferred.Amount;
            Emit(GameEventType.MoneyTransfer, $"{player.Name} thanh toán trả sau {deferred.Amount:N0}K cho {receiver.Name} khi qua ô Xuất Phát.", player.Id, receiver.Id, deferred.Amount);
        }
    }

    private bool IsTradeableProperty(string ownerId, int tileIndex)
    {
        if (!State.Properties.TryGetValue(tileIndex, out var prop)) return false;
        if (prop.OwnerId != ownerId || prop.Houses > 0) return false;
        var tile = State.Tiles[tileIndex];
        return tile.ColorGroupId is null || GetGroupProperties(tile.ColorGroupId).All(p => p.Houses == 0);
    }

    // ---------- Debt, Bankruptcy & Turn End ----------

    private void ChargePlayer(PlayerState player, int amount, string? creditorId, bool isTaxOrPenalty, string message)
    {
        player.Money -= amount;
        player.LastCreditorId = creditorId;

        if (creditorId is not null)
        {
            var creditor = GetPlayer(creditorId);
            if (creditor is not null) creditor.Money += amount;
            Emit(GameEventType.MoneyTransfer, message, player.Id, creditorId, amount, player.Position);
        }
        else
        {
            if (isTaxOrPenalty && State.Config.EnableFreeParkingJackpot)
                State.FreeParkingPot += amount;
            else
                State.BankMoney += amount;
            Emit(GameEventType.MoneyChanged, message, player.Id, amount: -amount, tileIndex: player.Position);
        }

        EvaluatePostCharge(player, creditorId);
    }

    private void EvaluatePostCharge(PlayerState player, string? creditorId)
    {
        if (player.Money >= 0)
        {
            State.Phase = TurnPhase.TurnEndReady;
            return;
        }

        if (State.Config.EnableDebtRecovery && player.Money >= State.Config.DebtLimit)
        {
            if (player.DebtTurnsRemaining <= 0)
                player.DebtTurnsRemaining = State.Config.DebtGraceTurns;
            Emit(GameEventType.DebtWarning, $"{player.Name} đang âm {player.Money:N0}K. Còn {player.DebtTurnsRemaining} lượt để gỡ nợ.", player.Id);
            State.Phase = TurnPhase.TurnEndReady;
            return;
        }

        State.PendingDebtAmount = Math.Abs(player.Money);
        State.PendingDebtCreditorId = creditorId;
        if (player.Id == State.CurrentPlayer.Id)
            State.Phase = TurnPhase.ResolvingDebt;
        Emit(GameEventType.DebtWarning, $"{player.Name} cần bán tài sản hoặc tuyên bố phá sản.", player.Id);
    }

    private void CheckDebtClearedOrRecovered(PlayerState player)
    {
        if (player.Money >= 0 && player.DebtTurnsRemaining > 0)
        {
            player.DebtTurnsRemaining = 0;
            player.LastCreditorId = null;
            Emit(GameEventType.Info, $"{player.Name} đã gỡ nợ thành công.", player.Id);
        }

        if (State.Phase == TurnPhase.ResolvingDebt && player.Id == State.CurrentPlayer.Id)
        {
            var threshold = State.Config.EnableDebtRecovery ? State.Config.DebtLimit : 0;
            if (player.Money >= threshold)
            {
                if (player.Money < 0 && player.DebtTurnsRemaining <= 0)
                    player.DebtTurnsRemaining = State.Config.DebtGraceTurns;
                State.PendingDebtAmount = 0;
                State.PendingDebtCreditorId = null;
                State.Phase = TurnPhase.TurnEndReady;
            }
        }
    }

    public void Surrender(string playerId)
    {
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt) return;

        player.LastCreditorId = null;
        if (State.PendingDebtCreditorId is not null)
            State.PendingDebtCreditorId = null;

        player.IsBankrupt = true;
        player.DebtTurnsRemaining = 0;
        ClearPlayerInsurance(player.Id);

        foreach (var prop in State.Properties.Values.Where(p => p.OwnerId == player.Id))
        {
            if (prop.Houses > 0)
            {
                if (prop.Houses == 5)
                {
                    if (!State.Config.UnlimitedHotels) State.HotelsRemaining++;
                }
                else if (!State.Config.UnlimitedHouses) State.HousesRemaining += prop.Houses;
                prop.Houses = 0;
                prop.BuildingType = Tier5BuildingType.None;
            }
            prop.OwnerId = null;
            prop.IsMortgaged = false;
        }

        foreach (var card in player.GetOutOfJailCards) ReturnCardToDeck(card);
        player.GetOutOfJailCards.Clear();
        player.Money = 0;
        player.BankDeposit = 0;
        player.BankLoan = 0;
        State.ActivePlayerLoans.RemoveAll(l => l.BorrowerId == player.Id || l.LenderId == player.Id);
        State.ActiveRentConcessions.RemoveAll(c => c.LandlordId == player.Id || c.BeneficiaryId == player.Id);
        State.ActiveDeferredPayments.RemoveAll(d => d.PayerId == player.Id || d.ReceiverId == player.Id);
        State.BonusRollAvailable = false;
        State.PendingDebtAmount = 0;

        if (State.Auction is not null)
        {
            State.Auction.EligiblePlayerIds.Remove(player.Id);
            State.Auction.PassedPlayerIds.Remove(player.Id);
        }

        Emit(GameEventType.Bankrupt, $"{player.Name} đã đầu hàng, toàn bộ đất trả về Ngân hàng.", player.Id);
        if (CheckGameOver()) return;
        if (player.Id == State.CurrentPlayer.Id)
            AdvanceToNextPlayer();
    }

    public void DeclareBankruptcy(string playerId)
    {
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt) return;

        var creditor = GetPlayer(State.PendingDebtCreditorId ?? player.LastCreditorId);
        player.IsBankrupt = true;
        player.DebtTurnsRemaining = 0;
        ClearPlayerInsurance(player.Id);

        foreach (var prop in State.Properties.Values.Where(p => p.OwnerId == player.Id))
        {
            if (prop.Houses > 0)
            {
                if (prop.Houses == 5)
                {
                    if (!State.Config.UnlimitedHotels) State.HotelsRemaining++;
                }
                else if (!State.Config.UnlimitedHouses) State.HousesRemaining += prop.Houses;
                prop.Houses = 0;
                prop.BuildingType = Tier5BuildingType.None;
            }

            if (creditor is not null && !creditor.IsBankrupt)
            {
                prop.OwnerId = creditor.Id;
            }
            else
            {
                prop.OwnerId = null;
                prop.IsMortgaged = false;
            }
        }

        if (creditor is not null && !creditor.IsBankrupt)
        {
            if (player.Money > 0) creditor.Money += player.Money;
            creditor.GetOutOfJailCards.AddRange(player.GetOutOfJailCards);
        }
        else
        {
            foreach (var card in player.GetOutOfJailCards) ReturnCardToDeck(card);
        }

        player.GetOutOfJailCards.Clear();
        player.Money = 0;
        player.BankDeposit = 0;
        player.BankLoan = 0;
        State.ActivePlayerLoans.RemoveAll(l => l.BorrowerId == player.Id || l.LenderId == player.Id);
        State.ActiveRentConcessions.RemoveAll(c => c.LandlordId == player.Id || c.BeneficiaryId == player.Id);
        State.ActiveDeferredPayments.RemoveAll(d => d.PayerId == player.Id || d.ReceiverId == player.Id);
        State.BonusRollAvailable = false;
        State.PendingDebtAmount = 0;
        State.PendingDebtCreditorId = null;

        Emit(GameEventType.Bankrupt, $"{player.Name} đã phá sản{(creditor is not null ? $", tài sản chuyển cho {creditor.Name}" : "")}.", player.Id);

        if (CheckGameOver()) return;
        if (player.Id == State.CurrentPlayer.Id)
            AdvanceToNextPlayer();
    }

    public void EndTurn()
    {
        var player = State.CurrentPlayer;
        if (State.Phase == TurnPhase.ResolvingDebt)
        {
            DeclareBankruptcy(player.Id);
            return;
        }
        if (State.Phase != TurnPhase.TurnEndReady) return;

        // Bonus roll from doubles does not consume a debt grace turn
        if (!player.IsBankrupt && State.BonusRollAvailable && !player.InJail && !State.ExitedJailByDoubleThisTurn)
        {
            State.BonusRollAvailable = false;
            State.Phase = TurnPhase.WaitingForRoll;
            Emit(GameEventType.Info, $"{player.Name} được tung thêm lượt do đổ đôi.", player.Id);
            return;
        }

        if (!player.IsBankrupt && player.IsInDebt)
        {
            if (!State.Config.EnableDebtRecovery || player.Money < State.Config.DebtLimit)
            {
                DeclareBankruptcy(player.Id);
                return;
            }

            player.DebtTurnsRemaining--;
            if (player.DebtTurnsRemaining <= 0)
            {
                Emit(GameEventType.DebtWarning, $"{player.Name} hết hạn {State.Config.DebtGraceTurns} lượt gỡ nợ.", player.Id);
                DeclareBankruptcy(player.Id);
                return;
            }
        }

        AdvanceToNextPlayer();
    }

    private void AdvanceToNextPlayer()
    {
        State.TurnCounter++;
        State.CurrentPlayer.ConsecutiveDoubles = 0;
        State.BonusRollAvailable = false;
        State.RolledDouble = false;
        State.ExitedJailByDoubleThisTurn = false;
        State.PendingTrade = null;
        State.BotProposedTradeThisTurn = false;

        var startIdx = State.CurrentPlayerIndex;
        for (var i = 1; i <= State.Players.Count; i++)
        {
            var next = (startIdx + i) % State.Players.Count;
            if (next <= startIdx) State.RoundNumber++;
            if (!State.Players[next].IsBankrupt)
            {
                State.CurrentPlayerIndex = next;
                break;
            }
        }

        if (CheckGameOver()) return;
        State.Phase = TurnPhase.WaitingForRoll;
    }

    private bool CheckGameOver()
    {
        var alive = State.Players.Where(p => !p.IsBankrupt).ToList();
        if (alive.Count <= 1)
        {
            State.WinnerId = alive.FirstOrDefault()?.Id;
            State.GameOverReason = "Người chơi cuối cùng còn trụ lại trên bàn cờ.";
            State.Phase = TurnPhase.GameOver;
            Emit(GameEventType.GameOver, $"Ván đấu kết thúc. Chiến thắng: {alive.FirstOrDefault()?.Name}.", State.WinnerId);
            return true;
        }

        if (State.Config.MaxRounds > 0 && State.RoundNumber > State.Config.MaxRounds)
        {
            var winner = alive.OrderByDescending(p => CalculateNetWorth(p.Id)).First();
            State.WinnerId = winner.Id;
            State.GameOverReason = $"Hết {State.Config.MaxRounds} vòng đấu — tính tổng tài sản.";
            State.Phase = TurnPhase.GameOver;
            Emit(GameEventType.GameOver, $"Hết {State.Config.MaxRounds} vòng. Chiến thắng: {winner.Name} ({CalculateNetWorth(winner.Id):N0}K).", winner.Id);
            return true;
        }

        return false;
    }

    // ---------- Helpers ----------

    public int CalculateNetWorth(string playerId)
    {
        var player = GetPlayer(playerId);
        if (player is null || player.IsBankrupt) return 0;

        var total = player.Money + player.BankDeposit - player.BankLoan;
        foreach (var prop in State.Properties.Values.Where(p => p.OwnerId == playerId))
        {
            var tile = State.Tiles[prop.TileIndex];
            total += prop.IsMortgaged ? GetMortgageValue(prop.TileIndex) : tile.Price;
            total += prop.Houses * tile.HouseCost;
        }
        total += player.GetOutOfJailCards.Count * State.Config.JailBail;
        total += State.ActivePlayerLoans.Where(l => l.LenderId == playerId).Sum(l => l.Principal);
        total -= State.ActivePlayerLoans.Where(l => l.BorrowerId == playerId).Sum(l => l.Principal);
        return total;
    }

    public bool OwnsFullColorGroup(string playerId, string colorGroupId)
        => State.Tiles
            .Where(t => t.ColorGroupId == colorGroupId)
            .All(t => State.Properties[t.Index].OwnerId == playerId);

    public bool ColorGroupHasMortgage(string colorGroupId)
        => State.Tiles
            .Where(t => t.ColorGroupId == colorGroupId)
            .Any(t => State.Properties[t.Index].IsMortgaged);

    public List<PropertyState> GetGroupProperties(string colorGroupId)
        => State.Tiles
            .Where(t => t.ColorGroupId == colorGroupId)
            .Select(t => State.Properties[t.Index])
            .ToList();

    public PlayerState? GetPlayer(string? id)
        => id is null ? null : State.Players.FirstOrDefault(p => p.Id == id);

    public void AddChatMessage(string playerId, string text, string? reactionId = null)
    {
        var player = GetPlayer(playerId);
        if (player is null) return;
        if (string.IsNullOrWhiteSpace(text) && string.IsNullOrWhiteSpace(reactionId)) return;

        State.ChatMessages.Add(new ChatMessage
        {
            PlayerId = player.Id,
            PlayerName = player.Name,
            ColorHex = player.ColorHex,
            SkinId = player.SkinId,
            Text = text.Trim(),
            ReactionId = reactionId
        });
        if (State.ChatMessages.Count > 120)
            State.ChatMessages.RemoveAt(0);
    }

    private int PayFromBank(PlayerState player, int amount)
    {
        if (amount <= 0) return 0;
        var paid = State.Config.UnlimitedBankMoney ? amount : Math.Min(amount, Math.Max(0, State.BankMoney));
        if (!State.Config.UnlimitedBankMoney) State.BankMoney -= paid;
        player.Money += paid;
        return paid;
    }

    private void PayToBank(PlayerState player, int amount, bool asTaxOrPenalty)
    {
        player.Money -= amount;
        if (asTaxOrPenalty && State.Config.EnableFreeParkingJackpot)
            State.FreeParkingPot += amount;
        else
            State.BankMoney += amount;
    }

    private void CheckMonopolyAnnouncement(PlayerState player, BoardTile tile)
    {
        if (tile.ColorGroupId is not null && OwnsFullColorGroup(player.Id, tile.ColorGroupId))
        {
            var group = State.ColorGroups.FirstOrDefault(g => g.Id == tile.ColorGroupId);
            Emit(GameEventType.MonopolyCompleted, $"{player.Name} đã sở hữu trọn bộ {group?.Name ?? tile.ColorGroupId}.", player.Id, tileIndex: tile.Index);
        }
    }

    private (int Houses, int Hotels) CountBuildings(string playerId)
    {
        var houses = 0;
        var hotels = 0;
        foreach (var p in State.Properties.Values.Where(p => p.OwnerId == playerId))
        {
            if (p.Houses == 5) hotels++;
            else houses += p.Houses;
        }
        return (houses, hotels);
    }

    private int ResolveCardTargetIndex(CardDefinition card)
    {
        if (!string.IsNullOrEmpty(card.TargetLandmarkKey))
        {
            var byKey = State.Tiles.FirstOrDefault(t => t.LandmarkKey == card.TargetLandmarkKey);
            if (byKey is not null) return byKey.Index;
        }
        return card.TargetTileIndex >= 0 ? card.TargetTileIndex % State.Tiles.Count : 0;
    }

    private int FindNearestTileIndex(int fromPos, TileType type)
    {
        var count = State.Tiles.Count;
        for (var step = 1; step <= count; step++)
        {
            var idx = (fromPos + step) % count;
            if (State.Tiles[idx].Type == type) return idx;
        }
        return fromPos;
    }

    private void ReturnCardToDeck(CardDefinition card)
    {
        var deck = card.Deck == CardDeckType.Chance ? State.ChanceDeck : State.CommunityChestDeck;
        deck.Add(card);
    }

    private static void TransferJailCards(PlayerState from, PlayerState to, int count)
    {
        for (var i = 0; i < count && from.GetOutOfJailCards.Count > 0; i++)
        {
            var c = from.GetOutOfJailCards[0];
            from.GetOutOfJailCards.RemoveAt(0);
            to.GetOutOfJailCards.Add(c);
        }
    }

    private void Emit(GameEventType type, string message, string? playerId = null, string? targetPlayerId = null, int amount = 0, int? tileIndex = null)
    {
        State.Events.Add(new GameEvent
        {
            Type = type,
            Message = message,
            PlayerId = playerId,
            TargetPlayerId = targetPlayerId,
            Amount = amount,
            TileIndex = tileIndex
        });
        if (State.Events.Count > 200)
            State.Events.RemoveAt(0);
    }
}
