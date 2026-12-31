namespace MonopolyVN.Core.Models;

public enum TileType
{
    Go,
    Property,
    Transport,
    Utility,
    Chance,
    CommunityChest,
    Tax,
    Jail,
    FreeParking,
    GoToJail
}

public enum SceneryType
{
    City,
    River,
    Park,
    Market,
    Tower,
    Heritage,
    Nightlife,
    Suburb,
    Transport,
    Utility,
    Special
}

public sealed class ColorGroup
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string ColorHex { get; set; } = "#F5A623";
    public int HouseCost { get; set; } = 500;
}

public sealed class BoardTile
{
    public int Index { get; set; }
    public string Name { get; set; } = string.Empty;
    public string District { get; set; } = string.Empty;
    public TileType Type { get; set; }
    public SceneryType Scenery { get; set; } = SceneryType.City;
    public string LandmarkKey { get; set; } = string.Empty;
    public string? ColorGroupId { get; set; }
    public int Price { get; set; }
    /// <summary>Rent for 0..4 houses, index 5 = hotel (in thousands VND, K).</summary>
    public int[] Rents { get; set; } = [];
    public int HouseCost { get; set; }
    public int TaxAmount { get; set; }
    /// <summary>Tile center X coordinate in tile-width units.</summary>
    public double LayoutX { get; set; }
    /// <summary>Tile center Y coordinate in tile-height units.</summary>
    public double LayoutY { get; set; }
    /// <summary>Forward path heading in radians (0 = +X, PI/2 = +Y).</summary>
    public double FacingAngle { get; set; }

    public int MortgageValue => Price / 2;
    public int UnmortgageCost => (int)Math.Ceiling(Price * 0.55);
    public bool IsOwnable => Type is TileType.Property or TileType.Transport or TileType.Utility;
}

public sealed class PropertyState
{
    public int TileIndex { get; set; }
    public string? OwnerId { get; set; }
    /// <summary>0..4 = houses, 5 = hotel.</summary>
    public int Houses { get; set; }
    public bool IsMortgaged { get; set; }
    public int TotalRentCollected { get; set; }
    public string? InsuredByPlayerId { get; set; }
    public int InsuranceSecondsRemaining { get; set; }
    public bool IsInsured => !string.IsNullOrEmpty(InsuredByPlayerId) && InsuranceSecondsRemaining > 0;
}
