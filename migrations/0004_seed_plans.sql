INSERT OR IGNORE INTO subscription_plans
  (code, name, tagline, price_paise, currency, billing_interval_days, quotas_json, features_json, is_active, sort_order, updated_at)
VALUES
  ('free', 'Free Explorer', 'Core career readiness checks free forever', 0, 'INR', 0,
   '{"interviewSessionsPerMonth":2,"aiHintsPerMonth":6,"portfolioAiEnhancementsPerMonth":2,"projectAiPerMonth":5,"careerRecommendationsPerMonth":4,"allowedTemplates":["minimal-professional","creative-portfolio"],"canExportPdf":true,"canPublishPortfolio":true}',
   '["Unlimited local browser Resume Roast scans","Full Job Gap Meter, Learning Hub & verified Free Certs directory","2 AI Interview Studio sessions / month (+ unlimited Offline Demo)","2 AI Portfolio enhancements / month with 2 starter templates","5 AI Project Lab assists & 4 AI Career Recommendation refreshes / month"]',
   1, 1, '2026-12-15T00:00:00.000Z');
INSERT OR IGNORE INTO subscription_plans
  (code, name, tagline, price_paise, currency, billing_interval_days, quotas_json, features_json, is_active, sort_order, updated_at)
VALUES
  ('monthly', 'Starter Monthly', 'Focused monthly interview & portfolio prep', 5900, 'INR', 30,
   '{"interviewSessionsPerMonth":12,"aiHintsPerMonth":40,"portfolioAiEnhancementsPerMonth":15,"projectAiPerMonth":30,"careerRecommendationsPerMonth":20,"allowedTemplates":["minimal-professional","creative-portfolio","technical-developer","data-ai","business-management"],"canExportPdf":true,"canPublishPortfolio":true}',
   '["Everything in Free forever","12 adaptive AI Interview Studio sessions / month","15 AI Portfolio rewrites & skill categorization credits / month","30 AI Project Lab assists & 20 Career Recommendation refreshes / month","All 5 industry portfolio templates & PDF export"]',
   1, 2, '2026-12-15T00:00:00.000Z');
INSERT OR IGNORE INTO subscription_plans
  (code, name, tagline, price_paise, currency, billing_interval_days, quotas_json, features_json, is_active, sort_order, updated_at)
VALUES
  ('half_yearly', 'Growth Semester', 'Best for semester placement preparation', 12900, 'INR', 180,
   '{"interviewSessionsPerMonth":25,"aiHintsPerMonth":80,"portfolioAiEnhancementsPerMonth":35,"projectAiPerMonth":60,"careerRecommendationsPerMonth":40,"allowedTemplates":["minimal-professional","creative-portfolio","technical-developer","data-ai","business-management"],"canExportPdf":true,"canPublishPortfolio":true}',
   '["25 adaptive AI Interview Studio sessions / month for 6 months","35 AI Portfolio enhancement credits / month","60 AI Project Lab assists & 40 Career Recommendation refreshes / month","All 5 industry templates + custom section ordering","Full saved interview scorecards & 7-day study plans"]',
   1, 3, '2026-12-15T00:00:00.000Z');
INSERT OR IGNORE INTO subscription_plans
  (code, name, tagline, price_paise, currency, billing_interval_days, quotas_json, features_json, is_active, sort_order, updated_at)
VALUES
  ('yearly', 'Career Annual', 'Year-round placement & internship coaching', 19900, 'INR', 365,
   '{"interviewSessionsPerMonth":50,"aiHintsPerMonth":160,"portfolioAiEnhancementsPerMonth":75,"projectAiPerMonth":120,"careerRecommendationsPerMonth":80,"allowedTemplates":["minimal-professional","creative-portfolio","technical-developer","data-ai","business-management"],"canExportPdf":true,"canPublishPortfolio":true}',
   '["50 adaptive AI Interview Studio sessions / month for 12 months","75 AI Portfolio enhancement credits / month","120 AI Project Lab assists & 80 Career Recommendation refreshes / month","All 5 templates + public share link & PDF export","Cross-device workspace history across all 12+ role tracks"]',
   1, 4, '2026-12-15T00:00:00.000Z');
