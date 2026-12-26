import SyncSchema from '../validation/SyncSchema.js';
import usersModel from '../models/usersModel.js';
import userLanguagesModel from '../models/userLanguagesModel.js';
import userVocabularyModel from '../models/userVocabularyModel.js';
import userSentencesModel from '../models/userSentencesModel.js';
import streakModel from '../models/streakModel.js';
import { checkSessions } from '../utils/gameSessions.js';

const syncController = {
  // Sync user progress and vocabulary changes
  async sync(req, res) {
    try {
      const userId = req.user.id;

      // Validate request data
      const { error, value } = SyncSchema.validate(req.body);
      if (error) {
        return res.status(400).json({
          message: 'Validation failed',
          errors: error.details.map(detail => detail.message),
        });
      }

      const { user_progress, vocabulary_changes, sentence_changes, game_sessions } = value;
      const syncResults = {};

      // Update user progress (energy, coins)
      if (user_progress) {
        const updatedUser = await usersModel.updateProfile(userId, user_progress);
        if (updatedUser) {
          syncResults.user_progress = {
            energy: updatedUser.energy,
            coins: updatedUser.coins,
          };
        }
      }

      // The app works out how much of the level is learned, and moves the user
      // up once it's all of it
      if (user_progress?.proficiency_level) {
        await userLanguagesModel.saveLevelProgress(
          userId,
          user_progress.current_user_languages_id,
          user_progress.proficiency_level,
          user_progress.level_percent
        );
      }

      if (user_progress?.experience !== undefined) {
        await userLanguagesModel.saveExperience(
          userId,
          user_progress.current_user_languages_id,
          user_progress.experience
        );
      }

      // Handle vocabulary changes if present
      if (vocabulary_changes) {
        const { inserts, updates, deletes } = vocabulary_changes;
        const currentUserLanguagesId = user_progress?.current_user_languages_id;
        
        if (!currentUserLanguagesId && (inserts && Object.keys(inserts).length > 0)) {
          return res.status(400).json({
            message: 'current_user_languages_id is required when inserting vocabulary',
          });
        }

        syncResults.vocabulary_changes = {};

        // Process deletes first
        if (deletes && Object.keys(deletes).length > 0) {
          const wordIdsToDelete = Object.keys(deletes).map(Number);
          const deletedWords = await userVocabularyModel.deleteVocabulary(userId, [wordIdsToDelete]);
          syncResults.vocabulary_changes.deletes = deletedWords.length;
        }

        // Process updates
        if (updates && Object.keys(updates).length > 0) {
          const updatedWords = await userVocabularyModel.update(
            userId,
            currentUserLanguagesId,
            updates
          );
          syncResults.vocabulary_changes.updates = updatedWords;
        }

        // Process inserts last
        if (inserts && Object.keys(inserts).length > 0) {
          const insertArray = Object.entries(inserts);
          const insertedWords = await userVocabularyModel.add(
            userId,
            insertArray,
            currentUserLanguagesId
          );
          syncResults.vocabulary_changes.inserts = insertedWords;
        }
      }

      // Handle sentence changes if present
      if (sentence_changes) {
        const { inserts, updates, deletes } = sentence_changes;
        const currentUserLanguagesId = user_progress?.current_user_languages_id;

        if (!currentUserLanguagesId && (inserts && Object.keys(inserts).length > 0)) {
          return res.status(400).json({
            message: 'current_user_languages_id is required when inserting sentences',
          });
        }

        syncResults.sentence_changes = {};

        // Process deletes first
        if (deletes && Object.keys(deletes).length > 0) {
          const sentenceIdsToDelete = Object.keys(deletes).map(Number);
          const deletedSentences = await userSentencesModel.deleteSentences(userId, [sentenceIdsToDelete]);
          syncResults.sentence_changes.deletes = deletedSentences.length;
        }

        // Process updates
        if (updates && Object.keys(updates).length > 0) {
          const updatedSentences = await userSentencesModel.update(
            userId,
            currentUserLanguagesId,
            updates
          );
          syncResults.sentence_changes.updates = updatedSentences;
        }

        // Process inserts last
        if (inserts && Object.keys(inserts).length > 0) {
          const insertArray = Object.entries(inserts);
          const insertedSentences = await userSentencesModel.add(
            userId,
            insertArray,
            currentUserLanguagesId
          );
          syncResults.sentence_changes.inserts = insertedSentences;
        }
      }

      // Finished game sessions extend the streak. The app removes every id it
      // sent once this succeeds: stored, already stored, or dropped as invalid
      // (which would never be accepted). `stored` lists the ones stored now
      // (not already stored, not rejected), so the app can add exactly those
      // to the activity it keeps; the streak comes back so the app can show
      // the server's count.
      if (game_sessions) {
        const { valid, rejected } = checkSessions(game_sessions.inserts);
        const stored = await streakModel.addSessions(userId, valid);
        syncResults.game_sessions = { rejected, stored };
        syncResults.streak = await streakModel.getStreak(userId);
      }

      res.status(200).json({
        message: 'Sync completed successfully',
        results: syncResults,
      });

    } catch (error) {
      console.error('Sync error:', error);
      res.status(500).json({
        message: 'Internal server error during sync',
      });
    }
  },
};

export default syncController;