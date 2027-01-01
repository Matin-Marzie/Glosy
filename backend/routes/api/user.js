import express from 'express';
import userController from '../../controllers/userController.js';
import syncController from '../../controllers/syncController.js';
import streakController from '../../controllers/streakController.js';
import verifyJWT from '../../middleware/verifyJWT.js';
import optionalVerifyJWT from '../../middleware/optionalVerifyJWT.js';
import { profilePictureLimiter } from '../../middleware/rateLimiter.js';

const router = express.Router();

/**
 * @swagger
 * /user/me:
 *   get:
 *     summary: Get current user's profile and progress
 *     description: Retrieve authenticated user's profile, progress (energy, coins, languages), and learned vocabulary for current language
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: User profile and progress fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/UserProfileProgressResponse'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized - Missing or invalid token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/me', verifyJWT, userController.getUserProfileProgress);

/**
 * @swagger
 * /user/known-translations:
 *   get:
 *     summary: Get translations the user knows from their other languages
 *     description: For the words of the current learning language, the translations that are in the user's vocabulary for another language they learn. The native language is not included.
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Known translations, by language code and word id
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 user_languages_id:
 *                   type: string
 *                 known_translations:
 *                   type: object
 *                   example: { "el": { "200000": "νερό" } }
 *       401:
 *         description: Unauthorized - Missing or invalid token
 *       404:
 *         description: The user has no current language
 *       500:
 *         description: Internal server error
 */
// Before '/:id', which would otherwise take 'known-translations' as a user id
router.get('/known-translations', verifyJWT, userController.getKnownTranslations);

/**
 * @swagger
 * /user/{id}:
 *   get:
 *     summary: Get user profile by ID
 *     description: Retrieve public profile information for a user by their ID
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: User ID
 *     responses:
 *       200:
 *         description: User profile retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     user:
 *                       allOf:
 *                         - $ref: '#/components/schemas/User'
 *                         - type: object
 *                           properties:
 *                             experience:
 *                               type: integer
 *                               description: Their total XP, of all their languages
 *                             streak:
 *                               type: object
 *                               description: Their daily streak; current is 0 once they missed a whole day in their own timezone
 *                               properties:
 *                                 current:
 *                                   type: integer
 *                                 longest:
 *                                   type: integer
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
// Before '/:id', which would otherwise take 'streak' and 'activity' as a user
// id. Their docs are further down, with the other streak routes.
router.get('/streak', verifyJWT, streakController.getStreak);
router.get('/activity', verifyJWT, streakController.getActivity);

router.get('/:id', userController.getUserById);

/**
 * @swagger
 * /user/{id}/reels:
 *   get:
 *     summary: Get a user's published reels
 *     description: Retrieve a user's own reels (public - no auth required), most recent first. If the caller is authenticated, each reel's user_interaction reflects the caller's own like/save state.
 *     tags: [User]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: User ID
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 30
 *           maximum: 50
 *         description: Maximum number of reels to return
 *     responses:
 *       200:
 *         description: Reels retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     reels:
 *                       type: array
 *                       items:
 *                         type: object
 *       400:
 *         description: Invalid user id
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/:id/reels', optionalVerifyJWT, userController.getUserReels);

/**
 * @swagger
 * /user/{id}/report:
 *   post:
 *     summary: Report a user's profile
 *     description: Records the current user's report against another user's profile for moderation review. Reporting the same profile again replaces the previous reason/timestamp instead of creating a duplicate.
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: User ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [reason]
 *             properties:
 *               reason:
 *                 type: string
 *                 enum: [spam, scam_or_fraud, nudity_or_sexual_content, violence_or_dangerous_content, hate_speech_or_symbols, harassment_or_bullying, false_information, other]
 *     responses:
 *       200:
 *         description: Profile reported successfully
 *       400:
 *         description: Invalid user id or reason, or reporting your own profile
 *       401:
 *         description: Unauthorized - Missing or invalid token
 *       404:
 *         description: User not found
 *       500:
 *         description: Internal server error
 */
router.post('/:id/report', verifyJWT, userController.reportUser);

/**
 * @swagger
 * /user/profile:
 *   patch:
 *     summary: Update current user's profile
 *     description: Update user profile information (username, email, language preferences)
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateProfileRequest'
 *     responses:
 *       200:
 *         description: Profile updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: 'Profile updated successfully'
 *                 data:
 *                   type: object
 *                   properties:
 *                     user:
 *                       $ref: '#/components/schemas/User'
 *       400:
 *         description: Invalid request data or no valid fields to update
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized - Missing or invalid token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: Username already taken
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.patch('/profile', verifyJWT, userController.updateProfile);

/**
 * @swagger
 * /user/profile-picture/upload-url:
 *   post:
 *     summary: Get a presigned URL for uploading a profile picture
 *     description: Returns a presigned CDN URL the client uploads the image to directly (HTTP PUT), plus the object key to confirm afterwards via PATCH /user/profile-picture
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [contentType, size]
 *             properties:
 *               fileName:
 *                 type: string
 *                 description: Original file name, used to derive the object key's extension
 *               contentType:
 *                 type: string
 *                 description: Image MIME type
 *                 example: image/jpeg
 *               size:
 *                 type: integer
 *                 description: File size in bytes (maximum 5MB)
 *     responses:
 *       200:
 *         description: Presigned upload URL created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 key:
 *                   type: string
 *                   description: Object key to send to PATCH /user/profile-picture once the upload completes
 *                 url:
 *                   type: string
 *                   description: Presigned URL to PUT the image to
 *       400:
 *         description: Invalid image type or file larger than 5MB
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized - Missing or invalid token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       429:
 *         description: Too many profile picture requests
 * /user/profile-picture:
 *   patch:
 *     summary: Set current user's profile picture from an uploaded file
 *     description: Confirms an image uploaded via the presigned URL from POST /user/profile-picture/upload-url and sets it as the authenticated user's profile picture, deleting any previous one uploaded by the user
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [key]
 *             properties:
 *               key:
 *                 type: string
 *                 description: Object key returned by POST /user/profile-picture/upload-url
 *     responses:
 *       200:
 *         description: Profile picture updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: 'Profile picture updated successfully'
 *                 data:
 *                   type: object
 *                   properties:
 *                     user:
 *                       $ref: '#/components/schemas/User'
 *       400:
 *         description: Missing or invalid key
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized - Missing or invalid token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/profile-picture/upload-url', verifyJWT, profilePictureLimiter, userController.presignProfilePicture);
router.patch('/profile-picture', verifyJWT, profilePictureLimiter, userController.updateProfilePicture);

/**
 * @swagger
 * /user/profile-picture:
 *   delete:
 *     summary: Remove current user's profile picture
 *     description: Removes the authenticated user's profile picture, reverting them to the default initial-letter avatar
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Profile picture removed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: 'Profile picture removed successfully'
 *                 data:
 *                   type: object
 *                   properties:
 *                     user:
 *                       $ref: '#/components/schemas/User'
 *       400:
 *         description: No profile picture to remove
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized - Missing or invalid token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.delete('/profile-picture', verifyJWT, userController.deleteProfilePicture);

/**
 * @swagger
 * /user/me:
 *   delete:
 *     summary: Delete current user's account
 *     description: Permanently delete the authenticated user's account and all associated data (languages, vocabulary progress). This action is irreversible.
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Account deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: 'Account deleted successfully'
 *       401:
 *         description: Unauthorized - Missing or invalid token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.delete('/me', verifyJWT, userController.deleteAccount);


/**
 * @swagger
 * /user/sync:
 *   post:
 *     summary: Sync user progress and vocabulary changes
 *     description: Synchronize frontend data with backend including user progress (energy, coins) and vocabulary changes (inserts, updates, deletes)
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               user_progress:
 *                 type: object
 *                 properties:
 *                   energy:
 *                     type: integer
 *                     minimum: 0
 *                     maximum: 100
 *                   coins:
 *                     type: integer
 *                     minimum: 0
 *                   current_user_languages_id:
 *                     type: integer
 *                   proficiency_level:
 *                     type: string
 *                     enum: [N, A1, A2, B1, B2, C1, C2, EX]
 *                     description: Level of the language in current_user_languages_id. Only ever raises the stored level.
 *                   level_percent:
 *                     type: integer
 *                     minimum: 0
 *                     maximum: 100
 *                     description: How much of that level is learned. Ignored if the level is lower than the stored one.
 *                   experience:
 *                     type: integer
 *                     minimum: 0
 *                     description: XP in the language in current_user_languages_id. Only ever raises the stored XP.
 *               vocabulary_changes:
 *                 type: object
 *                 properties:
 *                   inserts:
 *                     type: object
 *                   updates:
 *                     type: object
 *                   deletes:
 *                     type: object
 *               game_sessions:
 *                 type: object
 *                 description: Finished game sessions for the streak, keyed by a session id made by the app. Invalid sessions are dropped and listed in results.game_sessions.rejected; the ones stored by this sync (not already stored) are listed in results.game_sessions.stored; results.streak is the updated streak.
 *                 properties:
 *                   inserts:
 *                     type: object
 *                     additionalProperties:
 *                       type: object
 *                       properties:
 *                         game:
 *                           type: string
 *                           example: wordle
 *                         completed_at:
 *                           type: string
 *                           format: date-time
 *                         local_date:
 *                           type: string
 *                           format: date
 *                         utc_offset_minutes:
 *                           type: integer
 *                           example: 210
 *     responses:
 *       200:
 *         description: Sync completed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 results:
 *                   type: object
 *       400:
 *         description: Validation error
 *       500:
 *         description: Internal server error
 */
router.post('/sync', verifyJWT, syncController.sync);

/**
 * @swagger
 * /user/streak:
 *   get:
 *     summary: Get the user's daily streak
 *     description: Calculated from the distinct local dates on which the user finished a game. The latest run is still alive if last_day is today or yesterday in the user's own timezone, which the app decides.
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: The streak
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 length:
 *                   type: integer
 *                   description: Days in a row in the latest run, ending at last_day
 *                 last_day:
 *                   type: string
 *                   format: date
 *                   nullable: true
 *                   description: The latest local date with a finished game
 *                 longest:
 *                   type: integer
 *                   description: The longest run ever
 *                 current:
 *                   type: integer
 *                   description: length while last_day is the user's today or yesterday (in the timezone of their latest game), else 0
 *                 recent_days:
 *                   type: array
 *                   items:
 *                     type: string
 *                     format: date
 *                   description: Dates with a finished game in the last two weeks
 *                 first_day:
 *                   type: string
 *                   format: date
 *                   nullable: true
 *                   description: Date of the first finished game ever
 *       500:
 *         description: Internal server error
 */

/**
 * @swagger
 * /user/activity:
 *   get:
 *     summary: Get the user's finished games per day
 *     description: For the activity heatmap. Counts finished game sessions per local date in one calendar year (only the counts, at most ~5.5 KB). Days without a game are left out.
 *     tags: [User]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: query
 *         name: year
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 2024
 *         example: 2026
 *     responses:
 *       200:
 *         description: Games per day
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 days:
 *                   type: object
 *                   additionalProperties:
 *                     type: integer
 *                   example: { '2026-12-11': 3, '2026-12-12': 7 }
 *       400:
 *         description: Invalid year
 *       500:
 *         description: Internal server error
 */

export default router;

