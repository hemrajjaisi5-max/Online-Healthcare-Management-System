# MediCare — Medicine Management System

Flask + SQLite application based on the uploaded MediCare project.

## Features
- User registration, login and logout with hashed passwords
- Per-user medicine list: add, view, edit and delete
- Reminders: create, list, update status (Pending/Taken/Skipped), delete
- Loud repeating browser alarm for due medicine reminders, with a Stop Alarm control
- Browser notification permission prompt and reminder checks while the MediCare page is open
- Dashboard summary and general health-organization tips
- Responsive desktop and mobile interface

## Run on Windows
1. Extract this ZIP.
2. Open the `backend` folder in VS Code.
3. In the terminal run:

   ```powershell
   py -m venv venv
   .\venv\Scripts\activate
   pip install -r requirements.txt
   python app.py
   ```

4. Open http://127.0.0.1:5000
5. Select **Create account**, register, and log in.

SQLite database is created automatically in `backend/database/medicare.db`.

## Notes
This is a student project, not a certified medical product. The loud ringtone and browser-side reminder checks work while the MediCare page is open and after the user enables sound on that device. Browsers do not let a website force notification permission or guarantee a custom ringtone when the page/browser is closed. No Web Push, SMS or email delivery is configured. Do not use real patient data in a public demo. Before deployment, set a strong `SECRET_KEY`, disable debug mode, use HTTPS, and review privacy/security requirements.
