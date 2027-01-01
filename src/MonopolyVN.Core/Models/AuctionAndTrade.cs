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
    /// <summary>Rent discount offered by FromPlayer to ToPlayer (0, 25, 50, or 100%).</summary>
    public int RentDiscountPercentOffered { get; set; }
    /// <summary>Number of landings for offered rent discount (0, 1, 2, 3, or 5).</summary>
    public int RentDiscountUsesOffered { get; set; }
    /// <summary>Rent discount requested from ToPlayer (0, 25, 50, or 100%).</summary>
    public int RentDiscountPercentRequested { get; set; }
    /// <summary>Number of landings for requested rent discount (0, 1, 2, 3, or 5).</summary>
    public int RentDiscountUsesRequested { get; set; }
    /// <summary>Deferred cash promised by FromPlayer to ToPlayer on next GO pass (0..5000K).</summary>
    public int DeferredCashOffered { get; set; }
    /// <summary>Deferred cash requested from ToPlayer on next GO pass (0..5000K).</summary>
    public int DeferredCashRequested { get; set; }
    /// <summary>25% property share tile indices offered by FromPlayer.</summary>
    public List<int> SharesOffered { get; set; } = [];
    /// <summary>25% property share tile indices requested from ToPlayer.</summary>
    public List<int> SharesRequested { get; set; } = [];
    /// <summary>True if this offer is a counter-offer (prevents infinite Bot counter-offer loops).</summary>
    public bool IsCounterOffer { get; set; }
}

public sealed class RentConcessionContract
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public string LandlordId { get; set; } = string.Empty;
    public string BeneficiaryId { get; set; } = string.Empty;
    public int DiscountPercent { get; set; }
    public int RemainingUses { get; set; }
}

public sealed class DeferredPaymentContract
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..8];
    public string PayerId { get; set; } = string.Empty;
    public string ReceiverId { get; set; } = string.Empty;
    public int Amount { get; set; }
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
