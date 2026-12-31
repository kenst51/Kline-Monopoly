namespace MonopolyVN.Core.Models;

public sealed class AuctionState
{
    public int TileIndex { get; set; }
    public int HighestBid { get; set; } = 100;
    public string? HighestBidderId { get; set; }
    public List<string> EligiblePlayerIds { get; set; } = [];
    public List<string> PassedPlayerIds { get; set; } = [];
    public int CurrentBidderIndex { get; set; }

    public string? CurrentBidderId
        => EligiblePlayerIds.Count == 0 ? null : EligiblePlayerIds[CurrentBidderIndex % EligiblePlayerIds.Count];
}

public sealed class TradeOffer
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public string FromPlayerId { get; set; } = string.Empty;
    public string ToPlayerId { get; set; } = string.Empty;
    public int CashOffered { get; set; }
    public int CashRequested { get; set; }
    public List<int> PropertiesOffered { get; set; } = [];
    public List<int> PropertiesRequested { get; set; } = [];
    public int JailCardsOffered { get; set; }
    public int JailCardsRequested { get; set; }
    /// <summary>If true, FromPlayer pays 500K to the Bank to bail out ToPlayer upon acceptance (requires FromPlayer at Visiting Jail).</summary>
    public bool IncludesBailout { get; set; }
    /// <summary>If true, jailed FromPlayer asks free ToPlayer to pay 500K bail to the Bank (ToPlayer does NOT need to be at Visiting Jail).</summary>
    public bool RequestsBailout { get; set; }
}

public sealed class PlayerLoan
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public string BorrowerId { get; set; } = string.Empty;
    public string LenderId { get; set; } = string.Empty;
    public int Principal { get; set; }
    /// <summary>Interest percentage (0..25) paid to Lender each time Borrower passes Go.</summary>
    public int InterestRatePercent { get; set; } = 10;
}
