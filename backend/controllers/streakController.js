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
};

export default streakController;
