namespace MonopolyVN.Core.Models;

public enum BoardShape
{
    Square,
    Rectangle,
    Circle,
    Winding
}

public sealed class GameConfig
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
    public int JailBail { get; set; } = DefaultJailBail;

    public BoardShape BoardShape { get; set; } = BoardShape.Square;
    public bool EnableDynamicBoardScaling { get; set; } = true;
    public bool RequireFirstLapToBuy { get; set; } = true;
    public bool EnableAuction { get; set; } = false;
    public bool EnableBanking { get; set; } = true;
    public int DepositInterestRatePercent { get; set; } = 5;
    public int LoanInterestRatePercent { get; set; } = 10;
    public int MaxLoanCap { get; set; } = 10_000;
    public bool UnlimitedBankMoney { get; set; } = true;
    public bool EnableDebtRecovery { get; set; } = true;
    public int DebtLimit { get; set; } = DefaultDebtLimit;
    public int DebtGraceTurns { get; set; } = DefaultDebtGraceTurns;
    public bool EnableFreeParkingJackpot { get; set; } = true;
    /// <summary>0 = unlimited rounds (play until 1 player remains).</summary>
    public int MaxRounds { get; set; }
    /// <summary>0 = no timer, otherwise 30 or 60 seconds.</summary>
    public int TurnTimerSeconds { get; set; }
    public int BotDelayMs { get; set; } = 850;
    public List<CardDefinition> CustomCards { get; set; } = [];
}
