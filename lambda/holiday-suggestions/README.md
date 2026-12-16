# Holiday Deflector suggestions pot

Backend for the suggestions pot on `/holiday`. Visitors drop a phrase (and an
optional email) in the pot; Michael gets an email with **Approve** / **Reject**
buttons; approved phrases appear in the wheel's 🎁 mystery gift slice and the
suggester (if they left an email) is told it made the cut. The email address is
deleted as soon as the decision is made.

```
/holiday (S3) ──POST /suggest──▶ Lambda ──▶ DynamoDB (pending)
                                   └──▶ Zoho SMTP ──▶ Michael: Approve / Reject links
Michael taps Approve ─▶ GET /review (confirm page) ─▶ POST /review ─▶ DynamoDB (approved)
                                                              └──▶ email to suggester
/holiday (S3) ──GET /phrases──▶ Lambda ──▶ approved phrases for the mystery slice
```

The approve/reject links are signed with `APPROVE_SECRET`, so nobody can forge
them. Opening a link only shows a confirm button: email link scanners that
"click" links automatically can't approve or reject anything.

## One-time AWS setup (about 15 minutes, region us-east-1)

1. **DynamoDB** → Create table
   - Name: `foscanti-holiday-suggestions`
   - Partition key: `id` (String). Default settings (on-demand) are fine.
2. **Lambda** → Create function
   - Name: `foscanti-holiday-suggestions`, runtime **Node.js 20.x**
   - Configuration → Permissions → click the role → Add permissions → Create inline policy (JSON):
     ```json
     {
       "Version": "2012-10-17",
       "Statement": [{
         "Effect": "Allow",
         "Action": ["dynamodb:PutItem", "dynamodb:GetItem", "dynamodb:UpdateItem", "dynamodb:Scan"],
         "Resource": "arn:aws:dynamodb:us-east-1:ACCOUNT_ID:table/foscanti-holiday-suggestions"
       }]
     }
     ```
3. **Function URL** → Create
   - Auth type: `NONE`
   - CORS on: allowed origin `https://foscanti.com`, methods `GET, POST`, headers `Content-Type`
   - Copy the URL.
4. **Environment variables** (Configuration → Environment variables)
   | Key | Value |
   | --- | --- |
   | `TABLE_NAME` | `foscanti-holiday-suggestions` |
   | `APPROVE_SECRET` | a long random string, e.g. output of `openssl rand -hex 32` |
   | `PUBLIC_URL` | the Function URL from step 3 |
   | `SITE_URL` | `https://foscanti.com` |
   | `ZOHO_HOST`, `ZOHO_USER`, `ZOHO_PASS`, `CONTACT_EMAIL` | same values as `foscanti-contact-form` |
5. **GitHub** → repo Settings → Secrets and variables → Actions → New secret
   - `SUGGESTIONS_ENDPOINT` = the Function URL (no trailing slash needed)
6. Merge to `master`. The `Deploy Holiday Suggestions Lambda` workflow uploads the
   code, and the site deploy bakes the endpoint into `/holiday`.

Until step 5 is done the page still works; the pot just says it isn't switched on yet
and the mystery slice stays hidden.

## Changing your mind later

To pull an approved phrase, open the item in the DynamoDB console and change
`status` from `approved` to `rejected`.
