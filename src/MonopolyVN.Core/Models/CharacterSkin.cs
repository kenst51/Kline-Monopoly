namespace MonopolyVN.Core.Models;

public sealed record CharacterSkin(
    string Id,
    string Name,
    string Role,
    string DefaultColorHex,
    bool IsVip = false,
    string? MoveSkill = null,
    string? IncomeSkill = null,
    string? CardSkill = null,
    string? VipGroup = null,
    string? ChanceSkill = null);

public static class CharacterSkinCatalog
{
    public static readonly IReadOnlyList<CharacterSkin> Standard =
    [
        new("tycoon", "Tỷ Phú Sài Gòn", "Nhà đầu tư", "#F5A623"),
        new("astronaut", "Phi Hành Gia Kline", "Nhà thám hiểm", "#38BDF8"),
        new("aodai", "Cô Gái Áo Dài", "Di sản", "#F472B6"),
        new("shipper", "Shipper Công Nghệ", "Tốc độ", "#22C55E"),
        new("businessman", "Doanh Nhân Bitexco", "Tài chính", "#60A5FA"),
        new("trader", "Trader Nến Xanh", "Giao dịch", "#10B981"),
        new("barista", "Barista Cà Phê Bệt", "Sáng tạo", "#D97706"),
        new("cyclo", "Chú Ba Xích Lô", "Đường phố", "#FB923C"),
        new("hacker", "Kỹ Sư Thủ Đức", "Công nghệ", "#A78BFA"),
        new("vip", "Đại Gia Phú Mỹ Hưng", "Thượng lưu", "#EAB308"),
        new("artist", "Nghệ Sĩ Bùi Viện", "Âm nhạc", "#EC4899"),
        new("robot", "Trợ Lý AI", "Tự động", "#94A3B8")
    ];

    public static readonly IReadOnlyList<CharacterSkin> VipShinobi =
    [
        new("naruto", "Naruto", "Shinobi VIP", "#F97316", IsVip: true,
            MoveSkill: "Chạy Ninja", IncomeSkill: "Ảnh Phân Thân", CardSkill: "Rasengan", VipGroup: "shinobi"),
        new("sasuke", "Sasuke", "Shinobi VIP", "#3B82F6", IsVip: true,
            MoveSkill: "Chạy Ninja", IncomeSkill: "Hỏa Độn", CardSkill: "Chidori", VipGroup: "shinobi"),
        new("itachi", "Itachi", "Shinobi VIP", "#DC2626", IsVip: true,
            MoveSkill: "Đàn Quạ", IncomeSkill: "Hỏa Độn", CardSkill: "Sharingan", VipGroup: "shinobi"),
        new("minato", "Minato", "Shinobi VIP", "#FACC15", IsVip: true,
            MoveSkill: "Phi Lôi Thần Thuật", IncomeSkill: "Triệu Hồi Cóc", CardSkill: "Rasengan", VipGroup: "shinobi")
    ];

    public static readonly IReadOnlyList<CharacterSkin> VipSaiyan =
    [
        new("goku", "Goku", "Saiyan VIP", "#F97316", IsVip: true,
            MoveSkill: "SSJ1 Cân Đẩu Vân", IncomeSkill: "SSJ2 Kamehameha", CardSkill: "SSJ Blue Genkidama",
            VipGroup: "saiyan", ChanceSkill: "SSJ God Dragon Fist"),
        new("vegeta", "Vegeta", "Saiyan VIP", "#2563EB", IsVip: true,
            MoveSkill: "SSJ1 Bay", IncomeSkill: "SSJ2 Final Flash", CardSkill: "SSJ Blue Final Explosion",
            VipGroup: "saiyan", ChanceSkill: "SSJ God Galick Gun"),
        new("gohan", "Gohan", "Saiyan VIP", "#7C3AED", IsVip: true,
            MoveSkill: "SSJ1 Bay", IncomeSkill: "Great Saiyaman Kamehameha", CardSkill: "Mystic Masenko",
            VipGroup: "saiyan", ChanceSkill: "Beast Makankosappo"),
        new("trunks", "Trunks", "Saiyan VIP", "#38BDF8", IsVip: true,
            MoveSkill: "SSJ1 Bay", IncomeSkill: "SSJ2 Burning Attack", CardSkill: "SSJ Rage Sword of Hope",
            VipGroup: "saiyan", ChanceSkill: "SSJ4 Final Flash")
    ];

    public static readonly IReadOnlyList<CharacterSkin> Vip = [.. VipShinobi, .. VipSaiyan];

    public static readonly IReadOnlyList<CharacterSkin> All = [.. Standard, .. Vip];

    public static bool IsVipSkin(string? id)
        => !string.IsNullOrWhiteSpace(id) && Vip.Any(s => string.Equals(s.Id, id, StringComparison.OrdinalIgnoreCase));

    public static readonly IReadOnlyList<string> AuraPalette =
    [
        "#F5A623", "#38BDF8", "#22C55E", "#F43F5E",
        "#A78BFA", "#14B8A6", "#FB923C", "#EAB308",
        "#EC4899", "#60A5FA", "#84CC16", "#F87171"
    ];

    public static CharacterSkin GetById(string? id)
        => All.FirstOrDefault(s => s.Id == id) ?? All[0];

    public static string GenerateColor(int index)
    {
        if (index < AuraPalette.Count) return AuraPalette[index];
        // Golden-angle hue distribution so unlimited players stay visually distinct
        var hue = (index * 137.508) % 360.0;
        return HslToHex(hue, 72, 58);
    }

    public static string HslToHex(double h, double sPercent, double lPercent)
    {
        var s = sPercent / 100.0;
        var l = lPercent / 100.0;
        var c = (1 - Math.Abs(2 * l - 1)) * s;
        var x = c * (1 - Math.Abs((h / 60.0) % 2 - 1));
        var m = l - c / 2;
        var (r1, g1, b1) = h switch
        {
            < 60 => (c, x, 0.0),
            < 120 => (x, c, 0.0),
            < 180 => (0.0, c, x),
            < 240 => (0.0, x, c),
            < 300 => (x, 0.0, c),
            _ => (c, 0.0, x)
        };
        var r = (int)Math.Round((r1 + m) * 255);
        var g = (int)Math.Round((g1 + m) * 255);
        var b = (int)Math.Round((b1 + m) * 255);
        return $"#{r:X2}{g:X2}{b:X2}";
    }
}
