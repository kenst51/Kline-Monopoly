namespace MonopolyVN.Core.Models;

public enum OnlineActionType
{
    RollBoth,
    RollFirst,
    RollSecond,
    BuyProperty,
    DeclineProperty,
    SkipProperty,
    PlaceAuctionBid,
    PassAuction,
    AcknowledgeCard,
    BuildHouse,
    SellHouse,
    MortgageProperty,
    UnmortgageProperty,
    BuyLandInsurance,
    CancelLandInsurance,
    BuyPropertyShare,
    BuybackPropertyShare,
    UseJailCard,
    SellJailCard,
    DepositBank,
    WithdrawBank,
    TakeBankLoan,
    RepayBankLoan,
    ProposePlayerLoan,
    AcceptPlayerLoan,
    RejectPlayerLoan,
    RepayPlayerLoan,
    ProposeTrade,
    AcceptTrade,
    RejectTrade,
    EndTurn,
    Surrender,
    DeclareBankruptcy
}

/// <summary>
/// Serializable command sent from a Guest peer to the Host so the Host-authoritative MonopolyEngine
/// validates ownership and executes the action before broadcasting updated state to the room.
/// </summary>
public sealed class OnlineGameAction
{
    public OnlineActionType Type { get; set; }
    public string ActorPlayerId { get; set; } = string.Empty;
    public int TileIndex { get; set; } = -1;
    public int Amount { get; set; }
    public int IntArg { get; set; }
    public string? StringArg { get; set; }
    public TradeOffer? TradeOffer { get; set; }
}
