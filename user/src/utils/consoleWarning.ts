// A developer-console warning for visitors, matching the familiar browser security notice.
// This is informational only; it does not block DevTools or protect secrets.
console.log("%cStop!", "color:#ff0000;font-size:40px;font-weight:700;line-height:1;");
console.log(
  "%cThis is a browser feature intended for developers. If someone told you to copy-paste something here to enable a feature or \"hack\" someone's account, it's a scam and will give them access to your account.",
  "color:#e5e5e5;font-size:16px;line-height:1.5;padding-top:8px;border-top:1px solid rgba(255,255,255,.35);display:block;margin-top:8px;"
);
console.log(
  "%cNever paste code, tokens, passwords, or account details into this console.",
  "color:#e5e5e5;font-size:16px;line-height:1.5;padding-block:8px;border-bottom:1px solid rgba(255,255,255,.35);display:block;"
);
