import streakModel from '../models/streakModel.js';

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

  // Finished games per day for one calendar year, for the activity heatmap:
  // GET /user/activity?year=2026 -> { days: { 'YYYY-MM-DD': count } }. Only
  // the counts, about 15 bytes per day played (at most ~5.5 KB a year); the
  // app loads a year once per opening of the heatmap, for both its month
  // and year views.
  async getActivity(req, res) {
    const year = Number(req.query.year);
    const thisYear = new Date().getUTCFullYear();
    // From 2024, when games started being recorded; next year too, as a
    // timezone ahead of UTC may already be in it on 31 December
    if (!Number.isInteger(year) || year < 2024 || year > thisYear + 1) {
      return res.status(400).json({ message: `year must be a year from 2024 to ${thisYear + 1}` });
    }
    try {
      res.json({ days: await streakModel.getActivity(req.user.id, year) });
    } catch (error) {
      console.error('Get activity error:', error);
      res.status(500).json({ message: 'Failed to fetch activity' });
    }
  },
};

export default streakController;
