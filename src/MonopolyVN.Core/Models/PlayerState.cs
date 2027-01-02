namespace MonopolyVN.Core.Models;

public enum BotDifficulty
{
    Easy,
    Medium,
    Hard,
    Free
}

public sealed class PlayerSetup
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public string Name { get; set; } = "Người chơi";
    public string SkinId { get; set; } = "tycoon";
    public string ColorHex { get; set; } = "#F5A623";
    public bool IsBot { get; set; }
    public BotDifficulty BotDifficulty { get; set; } = BotDifficulty.Medium;
    public bool IsHost { get; set; }
}

public sealed class PlayerStats
{
    public int TotalRentCollected { get; set; }
    public int TotalRentPaid { get; set; }
    public int TimesInJail { get; set; }
    public int DoublesRolled { get; set; }
    public int TurnsTaken { get; set; }
    public int PropertiesBought { get; set; }
}

public sealed class PlayerState
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string SkinId { get; set; } = "tycoon";
    public string ColorHex { get; set; } = "#F5A623";
    public bool IsBot { get; set; }
    public BotDifficulty BotDifficulty { get; set; } = BotDifficulty.Medium;
    public bool IsDisconnected { get; set; }
    public int Money { get; set; }
    public int BankDeposit { get; set; }
    public int TotalDepositInterestEarned { get; set; }
    public int BankLoan { get; set; }
    public int LoanLapsHeld { get; set; }
    public int Position { get; set; }
    public int LapsCompleted { get; set; }
    public bool InJail { get; set; }
    public int JailTurns { get; set; }
    /// <summary>Remaining turns to bring Money back >= 0 before bankruptcy (0 = not in debt grace period).</summary>
    public int DebtTurnsRemaining { get; set; }
    public bool IsInDebt => Money < 0;
    public bool IsBankrupt { get; set; }
    public List<CardDefinition> GetOutOfJailCards { get; set; } = [];
    /// <summary>Legacy single-tile insurance lock retained for save compatibility; new insurance purchases/extensions clear it. Active reservations are tracked per PropertyState.</summary>
    public int? InsuranceLockedTileIndex { get; set; }
    public int ConsecutiveDoubles { get; set; }
    public string? LastCreditorId { get; set; }
    public PlayerStats Stats { get; set; } = new();
}
