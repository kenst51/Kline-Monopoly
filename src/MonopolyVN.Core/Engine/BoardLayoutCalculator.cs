using MonopolyVN.Core.Models;

namespace MonopolyVN.Core.Engine;

/// <summary>
/// Computes unified tile coordinates (in tile-size units) and a non-overlapping center panel rectangle
/// for all supported board shapes so both 2D/2.5D/Isometric views and 3D First-Person view share one source of truth.
/// </summary>
public static class BoardLayoutCalculator
{
    public static string GetShapeLabel(BoardShape shape) => shape switch
    {
        BoardShape.Rectangle => "Chữ nhật ngang",
        BoardShape.Circle => "Vòng tròn",
        BoardShape.Winding => "Đường uốn lượn",
        _ => "Hình vuông"
    };

    public static void ApplyLayout(GameState state)
    {
        var n = state.Tiles.Count;
        if (n < 4) return;

        switch (state.Config.BoardShape)
        {
            case BoardShape.Rectangle:
                ApplyRectangle(state, n);
                break;
            case BoardShape.Circle:
                ApplyCircle(state, n);
                break;
            case BoardShape.Winding:
                ApplyWinding(state, n);
                break;
            default:
                ApplySquare(state, n);
                break;
        }
    }

    private static void ApplySquare(GameState state, int n)
    {
        var side = state.BoardSideLength >= 2 ? state.BoardSideLength : (n / 4) + 1;
        var edge = side - 1;

        for (var i = 0; i < n; i++)
        {
            var t = state.Tiles[i];
            if (i <= edge)
            {
                t.LayoutX = (side - 0.5) - i;
                t.LayoutY = side - 0.5;
            }
            else if (i <= edge * 2)
            {
                t.LayoutX = 0.5;
                t.LayoutY = (side - 0.5) - (i - edge);
            }
            else if (i <= edge * 3)
            {
                t.LayoutX = 0.5 + (i - edge * 2);
                t.LayoutY = 0.5;
            }
            else
            {
                t.LayoutX = side - 0.5;
                t.LayoutY = 0.5 + (i - edge * 3);
            }
        }

        ApplyTangents(state);
        state.BoardWidthUnits = side;
        state.BoardHeightUnits = side;
        state.CenterBoxX = 1.06;
        state.CenterBoxY = 1.06;
        state.CenterBoxWidth = Math.Max(4.0, side - 2.12);
        state.CenterBoxHeight = Math.Max(4.0, side - 2.12);
    }

    private static void ApplyRectangle(GameState state, int n)
    {
        // Solve 2*(cols-1) + 2*(rows-1) = n with cols > rows (~16:9 feel)
        var half = n / 2;
        var cols = (int)Math.Ceiling(half * 0.64) + 1;
        var rows = half - cols + 2;
        while (rows < 6)
        {
            cols--;
            rows++;
        }

        var bottomLen = cols - 1;
        var leftLen = rows - 1;
        var topLen = cols - 1;

        for (var i = 0; i < n; i++)
        {
            var t = state.Tiles[i];
            if (i <= bottomLen)
            {
                t.LayoutX = (cols - 0.5) - i;
                t.LayoutY = rows - 0.5;
            }
            else if (i <= bottomLen + leftLen)
            {
                t.LayoutX = 0.5;
                t.LayoutY = (rows - 0.5) - (i - bottomLen);
            }
            else if (i <= bottomLen + leftLen + topLen)
            {
                t.LayoutX = 0.5 + (i - bottomLen - leftLen);
                t.LayoutY = 0.5;
            }
            else
            {
                var step = i - bottomLen - leftLen - topLen;
                t.LayoutX = cols - 0.5;
                t.LayoutY = 0.5 + step;
            }
        }

        ApplyTangents(state);
        state.BoardWidthUnits = cols;
        state.BoardHeightUnits = rows;
        state.CenterBoxX = 1.06;
        state.CenterBoxY = 1.06;
        state.CenterBoxWidth = Math.Max(4.5, cols - 2.12);
        state.CenterBoxHeight = Math.Max(3.8, rows - 2.12);
    }

    private static void ApplyCircle(GameState state, int n)
    {
        // Target minimum center-to-center chord spacing >= 1.18 tile units
        const double aspect = 1.24;
        const double minSpacing = 1.18;
        var ry = Math.Max(5.8, (n * minSpacing) / (2.0 * Math.PI * ((aspect + 1.0) / 2.0)));
        var rx = ry * aspect;

        var pad = 0.85;
        var width = rx * 2 + pad * 2;
        var height = ry * 2 + pad * 2;
        var cx = width / 2.0;
        var cy = height / 2.0;

        // Start bottom-right (PI/4) and go clockwise (+angle in screen coords where +Y is down)
        for (var i = 0; i < n; i++)
        {
            var theta = Math.PI * 0.25 + (2.0 * Math.PI * i) / n;
            var t = state.Tiles[i];
            t.LayoutX = cx + rx * Math.Cos(theta);
            t.LayoutY = cy + ry * Math.Sin(theta);
        }

        ApplyTangents(state);
        state.BoardWidthUnits = width;
        state.BoardHeightUnits = height;

        // Safe rectangle strictly inside the ellipse (sqrt(2)/2 * r minus tile half-diagonal margin)
        var innerW = Math.Max(4.8, (rx - 0.95) * 1.32);
        var innerH = Math.Max(4.0, (ry - 0.95) * 1.26);
        state.CenterBoxX = cx - innerW / 2.0;
        state.CenterBoxY = cy - innerH / 2.0;
        state.CenterBoxWidth = innerW;
        state.CenterBoxHeight = innerH;
    }

    private static void ApplyWinding(GameState state, int n)
    {
        // 4-lobe organic winding loop around center: r(theta) = rBase + amp * cos(4 * theta)
        // High-frequency arc-length sampling guarantees uniform tile spacing with zero overlap
        const double aspect = 1.18;
        const double minSpacing = 1.22;
        var rBase = Math.Max(6.4, (n * minSpacing) / (2.0 * Math.PI * 1.08));
        var amp = Math.Min(1.35, rBase * 0.14);

        const int samples = 720;
        var sx = new double[samples + 1];
        var sy = new double[samples + 1];
        var cumLen = new double[samples + 1];

        for (var s = 0; s <= samples; s++)
        {
            var theta = Math.PI * 0.25 + (2.0 * Math.PI * s) / samples;
            var r = rBase + amp * Math.Cos(4.0 * theta);
            sx[s] = r * aspect * Math.Cos(theta);
            sy[s] = r * Math.Sin(theta);
            if (s > 0)
            {
                var dx = sx[s] - sx[s - 1];
                var dy = sy[s] - sy[s - 1];
                cumLen[s] = cumLen[s - 1] + Math.Sqrt(dx * dx + dy * dy);
            }
        }

        var totalLen = cumLen[samples];
        var minX = sx.Min();
        var maxX = sx.Max();
        var minY = sy.Min();
        var maxY = sy.Max();
        var pad = 0.85;
        var width = (maxX - minX) + pad * 2;
        var height = (maxY - minY) + pad * 2;
        var shiftX = pad - minX;
        var shiftY = pad - minY;

        var cursor = 0;
        for (var i = 0; i < n; i++)
        {
            var targetLen = (totalLen * i) / n;
            while (cursor < samples - 1 && cumLen[cursor + 1] < targetLen)
                cursor++;

            var segLen = Math.Max(1e-6, cumLen[cursor + 1] - cumLen[cursor]);
            var alpha = (targetLen - cumLen[cursor]) / segLen;
            var t = state.Tiles[i];
            t.LayoutX = shiftX + sx[cursor] + (sx[cursor + 1] - sx[cursor]) * alpha;
            t.LayoutY = shiftY + sy[cursor] + (sy[cursor + 1] - sy[cursor]) * alpha;
        }

        ApplyTangents(state);
        state.BoardWidthUnits = width;
        state.BoardHeightUnits = height;

        // Safe rectangle strictly inside minimum inward radius (rBase - amp - tile margin)
        var innerR = Math.Max(3.6, rBase - amp - 1.0);
        var innerW = innerR * 1.38 * aspect;
        var innerH = innerR * 1.30;
        var cx = width / 2.0;
        var cy = height / 2.0;
        state.CenterBoxX = cx - innerW / 2.0;
        state.CenterBoxY = cy - innerH / 2.0;
        state.CenterBoxWidth = innerW;
        state.CenterBoxHeight = innerH;
    }

    private static void ApplyTangents(GameState state)
    {
        var n = state.Tiles.Count;
        for (var i = 0; i < n; i++)
        {
            var cur = state.Tiles[i];
            var nxt = state.Tiles[(i + 1) % n];
            cur.FacingAngle = Math.Atan2(nxt.LayoutY - cur.LayoutY, nxt.LayoutX - cur.LayoutX);
        }
    }
}
