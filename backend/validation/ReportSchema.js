import Joi from 'joi';

// For reel and profile reports. The reason columns of reel_reports and
// user_reports are free text - kept to a fixed set here so reports stay bucketable/actionable for moderation.
export const REPORT_REASONS = [
  'spam',
  'scam_or_fraud',
  'nudity_or_sexual_content',
  'violence_or_dangerous_content',
  'hate_speech_or_symbols',
  'harassment_or_bullying',
  'false_information',
  'other',
];

const ReportSchema = Joi.object({
  reason: Joi.string().valid(...REPORT_REASONS).required().messages({
    'any.required': 'reason is required',
    'any.only': `reason must be one of: ${REPORT_REASONS.join(', ')}`,
  }),
});

export default ReportSchema;
