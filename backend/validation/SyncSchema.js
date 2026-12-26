import Joi from 'joi';

const wordIdKey = Joi.string().pattern(/^\d+$/).message('Word ID keys must be numeric strings');
const sentenceIdKey = Joi.string().pattern(/^\d+$/).message('Sentence ID keys must be numeric strings');

const PROFICIENCY_LEVELS = ['N', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'EX'];

const SyncSchema = Joi.object({

  user_progress: Joi.object({
    energy: Joi.number().integer().min(0).max(100).messages({
      'number.base': 'Energy must be a number',
      'number.integer': 'Energy must be an integer',
      'number.min': 'Energy must be at least 0',
      'number.max': 'Energy must be at most 100',
    }),
    coins: Joi.number().integer().min(0).max(100000000).messages({
      'number.base': 'Coins must be a number',
      'number.integer': 'Coins must be an integer',
      'number.min': 'Coins must be at least 0',
      'number.max': 'Coins must be at most 100000000',
    }),
    current_user_languages_id: Joi.number().integer().required().messages({
          'number.base': 'current_user_languages_id must be a number',
          'number.integer': 'current_user_languages_id must be an integer',
          'any.required': 'current_user_languages_id is required for inserts',
        }),
    // Level of that language. Optional: older app versions don't send it.
    proficiency_level: Joi.string().valid(...PROFICIENCY_LEVELS).messages({
      'any.only': `proficiency_level must be one of ${PROFICIENCY_LEVELS.join(', ')}`,
    }),
    // How much of that level is learned
    level_percent: Joi.number().integer().min(0).max(100).messages({
      'number.base': 'level_percent must be a number',
      'number.integer': 'level_percent must be an integer',
      'number.min': 'level_percent must be at least 0',
      'number.max': 'level_percent must be at most 100',
    }),
    // XP in that language
    experience: Joi.number().integer().min(0).max(10000000).messages({
      'number.base': 'experience must be a number',
      'number.integer': 'experience must be an integer',
      'number.min': 'experience must be at least 0',
      'number.max': 'experience must be at most 10000000',
    }),
  }).min(1).messages({
    'object.min': 'user_progress must contain at least one field (energy or coins)',
  }),

  vocabulary_changes: Joi.object({

    inserts: Joi.object().pattern(
      wordIdKey,
      Joi.object({
        last_review: Joi.date().allow(null).messages({
          'date.base': 'last_review must be a valid date or null',
        }),
        created_at: Joi.date().required().messages({
          'date.base': 'created_at must be a valid date',
          'any.required': 'created_at is required for inserts',
        }),
        review_count: Joi.number().integer().min(0).messages({
          'number.base': 'review_count must be a number',
          'number.integer': 'review_count must be an integer',
          'number.min': 'review_count must be at least 0',
        }),
        next_review_at: Joi.date().allow(null).messages({
          'date.base': 'next_review_at must be a valid date or null',
        }),
        stability: Joi.number().allow(null).messages({
          'number.base': 'stability must be a number or null',
        }),
        difficulty: Joi.number().allow(null).messages({
          'number.base': 'difficulty must be a number or null',
        }),
        lapses: Joi.number().integer().min(0).messages({
          'number.base': 'lapses must be a number',
          'number.integer': 'lapses must be an integer',
          'number.min': 'lapses must be at least 0',
        }),
        fsrs_state: Joi.number().integer().min(0).max(3).messages({
          'number.base': 'fsrs_state must be a number',
          'number.integer': 'fsrs_state must be an integer',
          'number.min': 'fsrs_state must be at least 0',
          'number.max': 'fsrs_state must be at most 3',
        }),
        learning_steps: Joi.number().integer().min(0).messages({
          'number.base': 'learning_steps must be a number',
          'number.integer': 'learning_steps must be an integer',
          'number.min': 'learning_steps must be at least 0',
        }),
      })
    ).default({}).messages({
      'object.base': 'inserts must be an object',
    }),

    updates: Joi.object().pattern(
      wordIdKey,
      Joi.object({
        last_review: Joi.date().allow(null).messages({
          'date.base': 'last_review must be a valid date or null',
        }),
        review_count: Joi.number().integer().min(0).messages({
          'number.base': 'review_count must be a number',
          'number.integer': 'review_count must be an integer',
          'number.min': 'review_count must be at least 0',
        }),
        next_review_at: Joi.date().allow(null).messages({
          'date.base': 'next_review_at must be a valid date or null',
        }),
        stability: Joi.number().allow(null).messages({
          'number.base': 'stability must be a number or null',
        }),
        difficulty: Joi.number().allow(null).messages({
          'number.base': 'difficulty must be a number or null',
        }),
        lapses: Joi.number().integer().min(0).messages({
          'number.base': 'lapses must be a number',
          'number.integer': 'lapses must be an integer',
          'number.min': 'lapses must be at least 0',
        }),
        fsrs_state: Joi.number().integer().min(0).max(3).messages({
          'number.base': 'fsrs_state must be a number',
          'number.integer': 'fsrs_state must be an integer',
          'number.min': 'fsrs_state must be at least 0',
          'number.max': 'fsrs_state must be at most 3',
        }),
        learning_steps: Joi.number().integer().min(0).messages({
          'number.base': 'learning_steps must be a number',
          'number.integer': 'learning_steps must be an integer',
          'number.min': 'learning_steps must be at least 0',
        }),
      }).min(1).messages({
        'object.min': 'Each update entry must have at least one field',
      })
    ).default({}).messages({
      'object.base': 'updates must be an object',
    }),

    deletes: Joi.object().pattern(
      wordIdKey,
      Joi.boolean().valid(true).messages({
        'any.only': 'Delete values must be true',
      })
    ).default({}).messages({
      'object.base': 'deletes must be an object',
    }),

  }),

  sentence_changes: Joi.object({

    inserts: Joi.object().pattern(
      sentenceIdKey,
      Joi.object({
        mastery_level: Joi.number().integer().min(0).max(6).required().messages({
          'number.base': 'mastery_level must be a number',
          'number.integer': 'mastery_level must be an integer',
          'number.min': 'mastery_level must be at least 0',
          'number.max': 'mastery_level must be at most 6',
          'any.required': 'mastery_level is required for inserts',
        }),
        last_review: Joi.date().allow(null).messages({
          'date.base': 'last_review must be a valid date or null',
        }),
        created_at: Joi.date().required().messages({
          'date.base': 'created_at must be a valid date',
          'any.required': 'created_at is required for inserts',
        }),
        review_count: Joi.number().integer().min(0).messages({
          'number.base': 'review_count must be a number',
          'number.integer': 'review_count must be an integer',
          'number.min': 'review_count must be at least 0',
        }),
        next_review_at: Joi.date().allow(null).messages({
          'date.base': 'next_review_at must be a valid date or null',
        }),
      })
    ).default({}).messages({
      'object.base': 'inserts must be an object',
    }),

    updates: Joi.object().pattern(
      sentenceIdKey,
      Joi.object({
        mastery_level: Joi.number().integer().min(0).max(6).messages({
          'number.base': 'mastery_level must be a number',
          'number.integer': 'mastery_level must be an integer',
          'number.min': 'mastery_level must be at least 0',
          'number.max': 'mastery_level must be at most 6',
        }),
        last_review: Joi.date().allow(null).messages({
          'date.base': 'last_review must be a valid date or null',
        }),
        review_count: Joi.number().integer().min(0).messages({
          'number.base': 'review_count must be a number',
          'number.integer': 'review_count must be an integer',
          'number.min': 'review_count must be at least 0',
        }),
        next_review_at: Joi.date().allow(null).messages({
          'date.base': 'next_review_at must be a valid date or null',
        }),
      }).min(1).messages({
        'object.min': 'Each update entry must have at least one field',
      })
    ).default({}).messages({
      'object.base': 'updates must be an object',
    }),

    deletes: Joi.object().pattern(
      sentenceIdKey,
      Joi.boolean().valid(true).messages({
        'any.only': 'Delete values must be true',
      })
    ).default({}).messages({
      'object.base': 'deletes must be an object',
    }),

  }),

  // Finished game sessions, for the streak: { inserts: { [session id]: session } }.
  // Only the shape is checked here; each session is checked on its own in
  // utils/gameSessions.js, so one bad session is dropped instead of failing
  // the whole sync.
  game_sessions: Joi.object({
    inserts: Joi.object().pattern(Joi.string(), Joi.any()).max(1000).default({}).messages({
      'object.base': 'inserts must be an object',
      'object.max': 'At most 1000 game sessions per sync',
    }),
    updates: Joi.object().max(0).default({}),
    deletes: Joi.object().max(0).default({}),
  }),

}).min(1).messages({
  'object.min': 'Request body must contain at least user_progress, vocabulary_changes, sentence_changes or game_sessions',
});

export default SyncSchema;
