namespace MonopolyVN.Core.Models;

/// <summary>Creates complete rule sets, independent of previously edited settings.</summary>
public static class GameRulePresets
{
    public static GameConfig Create(string preset)
    {
        var config = new GameConfig();
        switch (preset)
        {
            case "pro":
                break;
            case "classic":
                config.RequireFirstLapToBuy = false;
                config.EnableAuction = true;
                config.EnableDynamicBoardScaling = false;
                config.EnableMarketEvents = false;
                config.EnableTier5SpecialBuildings = false;
                config.EnablePropertyShares = false;
                config.EnableLandInsurance = false;
                config.EnableProgressiveLoanRate = false;
                config.EnableBanking = false;
                config.EnableDebtRecovery = false;
                config.EnablePlayerLoans = false;
                config.EnableAdvancedTrades = false;
                config.EnableFreeParkingJackpot = false;
                break;
            case "blitz":
                config.RequireFirstLapToBuy = false;
                config.EnableFreeParkingJackpot = true;
                config.MaxRounds = 20;
                config.TurnTimerSeconds = 30;
                break;
            default:
                throw new ArgumentException("Unknown rule preset.", nameof(preset));
        }
        return config;
    }
}
