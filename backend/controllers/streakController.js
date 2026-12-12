import streakModel from '../models/streakModel.js';

// A year and a bit, enough for a yearly view; the app asks for one month.
const MAX_ACTIVITY_DAYS = 400;

const streakController = {
  // The signed-in user's streak. The app calls it after signing in and when
  // it starts, so a streak extended on another phone shows here too.
  async getStreak(req, res) {
    try {
      res.json(await streakModel.getStreak(req.user.id));
    } catch (error) {
      console.error('Get streak error:', error);
      res.status(500).json({ message: 'Failed to fetch streak' });
    }
  },

  // Finished games per day, for the activity heatmap:
  // GET /user/activity?from=2026-12-01&to=2026-12-31
  async getActivity(req, res) {
    const { from, to } = req.query;
    const isDate = (value) => typeof value === 'string'
      && /^\d{4}-\d{2}-\d{2}$/.test(value)
      && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
      && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
    if (!isDate(from) || !isDate(to) || from > to) {
      return res.status(400).json({ message: 'from and to must be dates (YYYY-MM-DD), from not after to' });
    }
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000;
    if (days > MAX_ACTIVITY_DAYS) {
      return res.status(400).json({ message: `At most ${MAX_ACTIVITY_DAYS} days at a time` });
    }

    try {
      res.json({ days: await streakModel.getActivity(req.user.id, from, to) });
    } catch (error) {
      console.error('Get activity error:', error);
      res.status(500).json({ message: 'Failed to fetch activity' });
    }
  },
};

export default streakController;
