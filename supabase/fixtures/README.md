# Synthetic pilot roster

`pilot-roster.csv` contains 20 fictional first-year students using reserved example.test email addresses. Use this file only in a local development or test cohort. These addresses cannot sign in with real Google accounts.

To import a roster, sign in as an authorized global governance user, open Settings → Imports → New Import, choose **Approved Student Roster**, select the target cohort, and upload a CSV. Google Sheets and Excel can export the sheet as CSV with the following headers.

```csv
email,academic_year
student@example.test,1
```

Preview the rows and stage the job. A second global governance user must approve it before execution. Reimporting the same active email, year and cohort preserves the existing assignment. A conflicting or inactive existing entry requires individual reconciliation. Uploading this roster creates eligibility entries; verified Google sign-in provisions memberships through the existing callback.

For a real pilot, use the approved institutional email list and the authorized cohort. Do not import this example file into a shared or production environment.
