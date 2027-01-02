namespace MonopolyVN.Core.Models;

public sealed partial class GameConfig
{
    private int _insuranceFirstMinutePercent = 15;
    public int InsuranceFirstMinutePercent { get => _insuranceFirstMinutePercent; set => _insuranceFirstMinutePercent = Math.Clamp(value, 1, 100); }

    private int _insuranceAdditionalMinuteStepPercent = 5;
    public int InsuranceAdditionalMinuteStepPercent { get => _insuranceAdditionalMinuteStepPercent; set => _insuranceAdditionalMinuteStepPercent = Math.Clamp(value, 0, 100); }

    private int _insuranceQuantitySurchargePercent = 50;
    public int InsuranceQuantitySurchargePercent { get => _insuranceQuantitySurchargePercent; set => _insuranceQuantitySurchargePercent = Math.Clamp(value, 0, 200); }

    private int _insuranceMaxMinutes = 5;
    public int InsuranceMaxMinutes { get => _insuranceMaxMinutes; set => _insuranceMaxMinutes = Math.Clamp(value, 1, 5); }

    private int _shareStakePercent = 25;
    public int ShareStakePercent { get => _shareStakePercent; set => _shareStakePercent = Math.Clamp(value, 1, 100); }

    private int _shareBuyPricePercent = 40;
    public int ShareBuyPricePercent { get => _shareBuyPricePercent; set => _shareBuyPricePercent = Math.Clamp(value, 1, 100); }

    private int _shareCreditCrunchPricePercent = 35;
    public int ShareCreditCrunchPricePercent { get => _shareCreditCrunchPricePercent; set => _shareCreditCrunchPricePercent = Math.Clamp(value, 1, 100); }

    private int _shareBuybackPricePercent = 50;
    public int ShareBuybackPricePercent { get => _shareBuybackPricePercent; set => _shareBuybackPricePercent = Math.Clamp(value, 1, 100); }

    private int _marketEventChancePercent = 35;
    public int MarketEventChancePercent { get => _marketEventChancePercent; set => _marketEventChancePercent = Math.Clamp(value, 0, 100); }

    private int _rentMultiplierPercent = 100;
    public int RentMultiplierPercent { get => _rentMultiplierPercent; set => _rentMultiplierPercent = Math.Clamp(value, 0, 300); }

    private int _taxMultiplierPercent = 100;
    public int TaxMultiplierPercent { get => _taxMultiplierPercent; set => _taxMultiplierPercent = Math.Clamp(value, 0, 300); }

    private int _loanCollateralPercent = 50;
    public int LoanCollateralPercent { get => _loanCollateralPercent; set => _loanCollateralPercent = Math.Clamp(value, 0, 100); }

    private Dictionary<MarketEventType, MarketEventRule> _marketEventRules = MarketEventRule.CreateDefaults();
    public Dictionary<MarketEventType, MarketEventRule> MarketEventRules
    {
        get => _marketEventRules;
        set => _marketEventRules = value ?? MarketEventRule.CreateDefaults();
    }

    public MarketEventRule GetMarketEventRule(MarketEventType type)
    {
        if (!MarketEventRules.TryGetValue(type, out var rule) || rule is null)
            MarketEventRules[type] = rule = MarketEventRule.CreateDefault(type);
        return rule;
    }
}

public sealed class MarketEventRule
{
    private double _weight;
    private int _durationSeconds = 150;
    public double Weight { get => _weight; set => _weight = double.IsFinite(value) ? Math.Clamp(value, 0, 100) : 0; }
    public int DurationSeconds { get => _durationSeconds; set => _durationSeconds = Math.Clamp(value, 1, 3600); }

    public static Dictionary<MarketEventType, MarketEventRule> CreateDefaults()
        => Enum.GetValues<MarketEventType>().ToDictionary(type => type, CreateDefault);

    public static MarketEventRule CreateDefault(MarketEventType type) => new()
    {
        Weight = type switch
        {
            MarketEventType.ConstructionStimulus or MarketEventType.MaterialInflation or MarketEventType.LocalLandBoom => 6,
            MarketEventType.GoldenInterestRate => 5,
            MarketEventType.MildRecession => 4,
            MarketEventType.TransitPeak => 3,
            MarketEventType.CreditCrunch => 2.5,
            MarketEventType.TourismBoom => 1.5,
            _ => 1
        },
        DurationSeconds = type switch
        {
            MarketEventType.GoldenInterestRate => 180,
            MarketEventType.TourismBoom or MarketEventType.LiquidityCrisis => 120,
            _ => 150
        }
    };

    public static string GetName(MarketEventType type) => type switch
    {
        MarketEventType.ConstructionStimulus => "Kích cầu đô thị",
        MarketEventType.MaterialInflation => "Lạm phát vật liệu",
        MarketEventType.LocalLandBoom => "Sốt đất cục bộ",
        MarketEventType.GoldenInterestRate => "Lãi suất vàng",
        MarketEventType.MildRecession => "Suy thoái nhẹ",
        MarketEventType.TransitPeak => "Cao điểm giao thông",
        MarketEventType.CreditCrunch => "Siết tín dụng",
        MarketEventType.TourismBoom => "Bùng nổ du lịch",
        _ => "Khủng hoảng thanh khoản"
    };
}
