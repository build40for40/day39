# Sharing to social media

Posting through each platform's own API is a lot of approval work for a day's build:

| Platform | Direct API catch |
| --- | --- |
| TikTok | Posts stay private until the app passes TikTok's audit; 5 users a day before that |
| YouTube | Uploads from an unverified project are locked private until audited |
| Instagram | Business or Creator accounts only, Meta app review, video fetched from a public URL |
| LinkedIn | Personal posting is open; company pages need Community Management API approval |
| X | Pay per use, about $0.015 a post, $0.20 with a link |

Proposal, in order:

1. **Download plus the phone's share sheet** (Web Share API with files): on a phone, "Share" hands the
   clip straight to the installed Instagram, TikTok, WhatsApp or LinkedIn app with the caption copied.
   No approvals, no cost.
2. **Later, one posting aggregator** (Upload-Post from about $16/month, or Zernio, priced per connected
   account) instead of five integrations: they hold the approved apps, the user connects their accounts
   once. Day35 planned Unipile, but that covers LinkedIn and messaging, not YouTube or TikTok.

Built today: step 1. Each highlight's Share button uses `navigator.share` with the file and a caption, and where the browser can't share files it downloads the file and copies the caption.
