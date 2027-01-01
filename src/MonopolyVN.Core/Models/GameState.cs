namespace MonopolyVN.Core.Models;

public enum TurnPhase
{
    WaitingForRoll,
    WaitingForSecondDie,
    AwaitingBuyDecision,
    InAuction,
    AwaitingCardAck,
    ResolvingDebt,
    TurnEndReady,
    GameOver
}

public enum GameEventType
{
    Info,
    DiceRolled,
    PlayerMoved,
    MoneyChanged,
    MoneyTransfer,
    PropertyBought,
    HouseBuilt,
    HouseSold,
    Mortgaged,
    CardDrawn,
    JailEntered,
    JailExited,
    JailAmnesty,
    DebtWarning,
    Bankrupt,
    AuctionStarted,
    AuctionEnded,
    TradeCompleted,
    MonopolyCompleted,
    GameOver
}

public enum MarketEventType
{
    ConstructionStimulus,
    MaterialInflation,
    LocalLandBoom,
    GoldenInterestRate,
    MildRecession,
    TransitPeak,
    CreditCrunch,
    TourismBoom,
    LiquidityCrisis
}

public sealed class MarketEventState
{
    public MarketEventType Type { get; set; }
    public string RarityLabel { get; set; } = "Phổ biến";
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string? TargetColorGroupId { get; set; }
    public int SecondsRemaining { get; set; }
}

public sealed class GameEvent
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public GameEventType Type { get; set; }
    public string Message { get; set; } = string.Empty;
    public string? PlayerId { get; set; }
    public string? TargetPlayerId { get; set; }
    public int Amount { get; set; }
    public int? TileIndex { get; set; }
    public DateTime TimestampUtc { get; set; } = DateTime.UtcNow;
}

public sealed class ChatMessage
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public string PlayerId { get; set; } = string.Empty;
    public string PlayerName { get; set; } = string.Empty;
    public string ColorHex { get; set; } = "#F5A623";
    public string SkinId { get; set; } = "tycoon";
    public string Text { get; set; } = string.Empty;
    public string? ReactionId { get; set; }
    public DateTime TimestampUtc { get; set; } = DateTime.UtcNow;
}

public sealed class GameState
{
    public const int CurrentSaveVersion = 1;
    public int SaveVersion { get; set; } = CurrentSaveVersion;
    public string GameId { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public int RngSeed { get; set; } = Random.Shared.Next();
    public GameConfig Config { get; set; } = new();

    public int BoardSideLength { get; set; } = 11;
    public double BoardWidthUnits { get; set; } = 11;
    public double BoardHeightUnits { get; set; } = 11;
    public double CenterBoxX { get; set; } = 1.05;
    public double CenterBoxY { get; set; } = 1.05;
    public double CenterBoxWidth { get; set; } = 8.9;
    public double CenterBoxHeight { get; set; } = 8.9;
    public int GoIndex { get; set; }
    public int JailIndex { get; set; } = 10;
    public int FreeParkingIndex { get; set; } = 20;
    public int GoToJailIndex { get; set; } = 30;

    public List<ColorGroup> ColorGroups { get; set; } = [];
    public List<BoardTile> Tiles { get; set; } = [];
    public Dictionary<int, PropertyState> Properties { get; set; } = [];
    public List<PlayerState> Players { get; set; } = [];

    public int CurrentPlayerIndex { get; set; }
    public int RoundNumber { get; set; } = 1;
    public int TurnCounter { get; set; }
    public TurnPhase Phase { get; set; } = TurnPhase.WaitingForRoll;

    public int Die1 { get; set; } = 1;
    public int Die2 { get; set; } = 1;
    public bool RolledDouble { get; set; }
    public bool BonusRollAvailable { get; set; }
    public bool ExitedJailByDoubleThisTurn { get; set; }
    public int PendingBuyTileIndex { get; set; } = -1;
    public int PendingDebtAmount { get; set; }
    public string? PendingDebtCreditorId { get; set; }

    public int BankMoney { get; set; } = GameConfig.DefaultBankBaseMoney;
    public int FreeParkingPot { get; set; }
    public MarketEventState? ActiveMarketEvent { get; set; }
    public int MarketSecondsUntilNextCheck { get; set; } = 120;
    public int HousesRemaining { get; set; } = 32;
    public int HotelsRemaining { get; set; } = 12;

    public List<CardDefinition> ChanceDeck { get; set; } = [];
    public List<CardDefinition> CommunityChestDeck { get; set; } = [];
    public CardDefinition? DrawnCard { get; set; }

    public AuctionState? Auction { get; set; }
    public TradeOffer? PendingTrade { get; set; }
    public PlayerLoan? PendingLoanRequest { get; set; }
    public List<PlayerLoan> ActivePlayerLoans { get; set; } = [];
    public List<RentConcessionContract> ActiveRentConcessions { get; set; } = [];
    public List<DeferredPaymentContract> ActiveDeferredPayments { get; set; } = [];
    public Dictionary<string, int> TradeRejectCooldownRound { get; set; } = [];
    public bool BotProposedTradeThisTurn { get; set; }

    public List<GameEvent> Events { get; set; } = [];
    public List<ChatMessage> ChatMessages { get; set; } = [];

    public string? WinnerId { get; set; }
    public string? GameOverReason { get; set; }

    public PlayerState CurrentPlayer => Players[CurrentPlayerIndex];
    public int LastDiceTotal => Die1 + Die2;
}
