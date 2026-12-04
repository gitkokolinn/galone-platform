// Local developer testing only.
//
// Copy this file to localKeys.cjs (same folder) and put your own key there.
// localKeys.cjs is gitignored, so it will not show up in git status/diff.
// Never copy a real key into this example file or any tracked file.
//
// The API reads environment variables first. This file is only a fallback for
// local testing when you do not want to create a .env file.
module.exports = {
  // AI_PROVIDER: 'deepseek',
  // AI_MODEL: 'deepseek-chat',
  DEEPSEEK_API_KEY: 'sk-13fd7112a3094c5382a7503ca50c86cc',
  // OPENAI_API_KEY: 'sk-...',
  // GEMINI_API_KEY: '...'
}
