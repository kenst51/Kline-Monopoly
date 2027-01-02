namespace MonopolyVN.Core.Models;

public enum BoardShape
{
    Square,
    Rectangle,
    Circle,
    Winding
}

public sealed partial class GameConfig
{
    public const int DefaultStartingMoney = 15_000;
    public const int DefaultGoBonus = 2_000;
    public const int DefaultJailBail = 500;
    public const int DefaultBankBaseMoney = 205_800;
    public const int BankMoneyPerExtraPlayer = 50_000;
    public const int DefaultDebtLimit = -5_000;
    public const int DefaultDebtGraceTurns = 3;
    public const int MaxJailTurnsBeforeForcedPay = 3;
    public const int JailAmnestyTurn = 5;
    public const int MaxLandInsuranceMinutes = 5;

    public int StartingMoney { get; set; } = DefaultStartingMoney;
    public int GoBonus { get; set; } = DefaultGoBonus;
    private int _jailBail = DefaultJailBail;
    public int JailBail { get => _jailBail; set => _jailBail = Math.Max(0, value); }
    private int _jailForcedPaymentTurns = MaxJailTurnsBeforeForcedPay;
    private int _jailAmnestyTurns = JailAmnestyTurn;
    public int JailForcedPaymentTurns
    {
        get => _jailForcedPaymentTurns;
        set
        {
            _jailForcedPaymentTurns = Math.Clamp(value, 1, 100);
            _jailAmnestyTurns = Math.Max(_jailAmnestyTurns, _jailForcedPaymentTurns);
        }
    }
    public int JailAmnestyTurns { get => _jailAmnestyTurns; set => _jailAmnestyTurns = Math.Clamp(value, JailForcedPaymentTurns, 100); }
    public bool EnableEvenBuilding { get; set; } = true;
    public bool EnableEvenSelling { get; set; } = true;
    private int _buildingRefundPercent = 50;
    private int _mortgagePercent = 50;
    private int _mortgageInterestPercent = 10;
    private int _auctionStartingBid = 100;
    private int _auctionBidIncrement = 100;
    public int BuildingRefundPercent { get => _buildingRefundPercent; set => _buildingRefundPercent = Math.Clamp(value, 0, 100); }
    public int MortgagePercent { get => _mortgagePercent; set => _mortgagePercent = Math.Clamp(value, 0, 100); }
    public int MortgageInterestPercent { get => _mortgageInterestPercent; set => _mortgageInterestPercent = Math.Clamp(value, 0, 100); }
    public int AuctionStartingBid { get => _auctionStartingBid; set => _auctionStartingBid = Math.Clamp(value, 1, 1_000_000); }
    public int AuctionBidIncrement { get => _auctionBidIncrement; set => _auctionBidIncrement = Math.Clamp(value, 1, 1_000_000); }
    public bool AllowFirstLapDeposits { get; set; }

    public BoardShape BoardShape { get; set; } = BoardShape.Square;
    public bool EnableDynamicBoardScaling { get; set; } = true;
    public bool RequireFirstLapToBuy { get; set; } = true;
    public bool EnableAuction { get; set; } = false;
    public bool EnableLandInsurance { get; set; } = true;
    public bool EnableBanking { get; set; } = true;
    public int DepositInterestRatePercent { get; set; } = 5;
    public int LoanInterestRatePercent { get; set; } = 10;
    public bool EnableProgressiveLoanRate { get; set; } = true;
    public int MaxLoanCap { get; set; } = 10_000;
    public bool UnlimitedBankMoney { get; set; } = true;
    public bool UnlimitedHouses { get; set; }
    public bool UnlimitedHotels { get; set; }
    public bool EnablePlayerLoans { get; set; } = true;
    public bool EnableAdvancedTrades { get; set; } = true;
    public int CustomBankBaseMoney { get; set; } = DefaultBankBaseMoney;
    public bool EnableMarketEvents { get; set; } = true;
    public int MarketCheckIntervalSeconds { get; set; } = 120;
    public bool EnableTier5SpecialBuildings { get; set; } = true;
    public bool EnablePropertyShares { get; set; } = true;
    public int MaxSharesPerPlayer { get; set; } = 2;
    public bool EnableDebtRecovery { get; set; } = true;
    public int DebtLimit { get; set; } = DefaultDebtLimit;
    public int DebtGraceTurns { get; set; } = DefaultDebtGraceTurns;
    public bool EnableFreeParkingJackpot { get; set; } = false;
    /// <summary>0 = unlimited rounds (play until 1 player remains).</summary>
    public int MaxRounds { get; set; }
    /// <summary>0 = no timer, otherwise 30 or 60 seconds.</summary>
    public int TurnTimerSeconds { get; set; }
    public int BotDelayMs { get; set; } = 850;
    public BotDifficulty DefaultBotDifficulty { get; set; } = BotDifficulty.Medium;
    public List<CardDefinition> CustomCards { get; set; } = [];
}
