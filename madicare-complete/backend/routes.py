from datetime import date
import sqlite3
from functools import wraps
from flask import Blueprint, render_template, request, redirect, url_for, flash, session, current_app
from database import get_db
from model import create_user, authenticate_user

bp = Blueprint("main", __name__)

def login_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        user_id = session.get("user_id")
        if not user_id:
            flash("Please log in to continue.", "info")
            return redirect(url_for("main.login"))

        # A redeploy or restored SQLite file can leave an old browser session
        # whose user row no longer exists. Clear it before any foreign-key write.
        user = get_db().execute(
            "SELECT id FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        if user is None:
            session.clear()
            flash(
                "Your previous session is no longer linked to an account. "
                "Please create an account again or log in with an existing account.",
                "warning"
            )
            return redirect(url_for("main.login"))

        return fn(*args, **kwargs)
    return wrapped

@bp.route("/")
def index():
    return redirect(url_for("main.dashboard")) if session.get("user_id") else render_template("index.html")

@bp.route("/register", methods=["GET","POST"])
def register():
    if request.method == "POST":
        name=request.form.get("name","").strip()
        email=request.form.get("email","").strip()
        password=request.form.get("password","")
        if not name or not email or not password:
            flash("Complete all required fields.", "error")
        elif len(password)<8:
            flash("Password must contain at least 8 characters.", "error")
        elif password != request.form.get("confirm_password",""):
            flash("Passwords do not match.", "error")
        else:
            try:
                create_user(name,email,password)
                flash("Account created. Please log in.", "success")
                return redirect(url_for("main.login"))
            except sqlite3.IntegrityError:
                flash("That email is already registered.", "error")
    return render_template("auth.html", mode="register")

@bp.route("/login", methods=["GET","POST"])
def login():
    if request.method == "POST":
        user=authenticate_user(request.form.get("email","").strip(),request.form.get("password",""))
        if user:
            session.clear()
            session["user_id"],session["user_name"]=user["id"],user["name"]
            return redirect(url_for("main.dashboard"))
        flash("Email or password is incorrect.", "error")
    return render_template("auth.html", mode="login")

@bp.route("/logout")
def logout():
    session.clear()
    flash("You have been logged out.", "success")
    return redirect(url_for("main.index"))

@bp.route("/dashboard")
@login_required
def dashboard():
    db=get_db(); uid=session["user_id"]
    meds=db.execute("SELECT * FROM medicines WHERE user_id=? ORDER BY name",(uid,)).fetchall()
    reminders=db.execute("""SELECT r.*,m.name AS medicine_name,m.dosage FROM reminders r
      JOIN medicines m ON m.id=r.medicine_id WHERE r.user_id=?
      ORDER BY r.reminder_date,r.reminder_time LIMIT 8""",(uid,)).fetchall()
    pending=db.execute("SELECT COUNT(*) FROM reminders WHERE user_id=? AND status='Pending'",(uid,)).fetchone()[0]
    return render_template("dashboard.html",medicines=meds,reminders=reminders,pending=pending)

@bp.route("/medicines")
@login_required
def medicines():
    rows=get_db().execute("SELECT * FROM medicines WHERE user_id=? ORDER BY created_at DESC",(session["user_id"],)).fetchall()
    return render_template("medicines.html",medicines=rows)

@bp.route("/medicines/add",methods=["POST"])
@login_required
def add_medicine():
    f=request.form; name=f.get("name","").strip(); dosage=f.get("dosage","").strip(); freq=f.get("frequency","").strip()
    if not all([name,dosage,freq]):
        flash("Name, dosage and frequency are required.","error")
    else:
        get_db().execute("""INSERT INTO medicines(user_id,name,dosage,frequency,notes,start_date,end_date)
          VALUES(?,?,?,?,?,?,?)""",(session["user_id"],name,dosage,freq,f.get("notes","").strip(),f.get("start_date",""),f.get("end_date","")))
        get_db().commit(); flash("Medicine saved.","success")
    return redirect(url_for("main.medicines"))

@bp.route("/medicines/<int:item_id>/edit",methods=["POST"])
@login_required
def edit_medicine(item_id):
    f=request.form
    get_db().execute("""UPDATE medicines SET name=?,dosage=?,frequency=?,notes=?,start_date=?,end_date=?
      WHERE id=? AND user_id=?""",(f.get("name","").strip(),f.get("dosage","").strip(),f.get("frequency","").strip(),
      f.get("notes","").strip(),f.get("start_date",""),f.get("end_date",""),item_id,session["user_id"]))
    get_db().commit(); flash("Medicine updated.","success")
    return redirect(url_for("main.medicines"))

@bp.route("/medicines/<int:item_id>/delete",methods=["POST"])
@login_required
def delete_medicine(item_id):
    get_db().execute("DELETE FROM medicines WHERE id=? AND user_id=?",(item_id,session["user_id"]))
    get_db().commit(); flash("Medicine deleted.","success")
    return redirect(url_for("main.medicines"))

@bp.route("/reminders")
@login_required
def reminders():
    db=get_db(); uid=session["user_id"]
    rows=db.execute("""SELECT r.*,m.name AS medicine_name,m.dosage FROM reminders r
      JOIN medicines m ON m.id=r.medicine_id WHERE r.user_id=? ORDER BY r.reminder_date,r.reminder_time""",(uid,)).fetchall()
    meds=db.execute("SELECT id,name,dosage FROM medicines WHERE user_id=? ORDER BY name",(uid,)).fetchall()
    return render_template("reminders.html",reminders=rows,medicines=meds,today=date.today().isoformat())

@bp.route("/reminders/add",methods=["POST"])
@login_required
def add_reminder():
    f=request.form; mid=f.get("medicine_id",type=int)
    med=get_db().execute("SELECT id FROM medicines WHERE id=? AND user_id=?",(mid,session["user_id"])).fetchone()
    if not med or not f.get("reminder_date") or not f.get("reminder_time"):
        flash("Choose a medicine, date and time.","error")
    else:
        get_db().execute("INSERT INTO reminders(user_id,medicine_id,reminder_date,reminder_time) VALUES(?,?,?,?)",
          (session["user_id"],mid,f["reminder_date"],f["reminder_time"]))
        get_db().commit(); flash("Reminder created.","success")
    return redirect(url_for("main.reminders"))

@bp.route("/reminders/<int:item_id>/status",methods=["POST"])
@login_required
def reminder_status(item_id):
    status=request.form.get("status")
    if status not in ("Pending","Taken","Skipped"):
        flash("Invalid status.","error")
    else:
        get_db().execute("UPDATE reminders SET status=? WHERE id=? AND user_id=?",(status,item_id,session["user_id"]))
        get_db().commit()
    return redirect(url_for("main.reminders"))

@bp.route("/reminders/<int:item_id>/delete",methods=["POST"])
@login_required
def delete_reminder(item_id):
    get_db().execute("DELETE FROM reminders WHERE id=? AND user_id=?",(item_id,session["user_id"]))
    get_db().commit(); flash("Reminder deleted.","success")
    return redirect(url_for("main.reminders"))

@bp.route("/api/reminders")
@login_required
def api_reminders():
    """Return pending reminders for browser-side alerts."""
    rows = get_db().execute(
        """SELECT r.id, r.reminder_date, r.reminder_time, r.status,
                  m.name AS medicine_name, m.dosage
           FROM reminders r JOIN medicines m ON m.id = r.medicine_id
           WHERE r.user_id = ? AND r.status = 'Pending'
           ORDER BY r.reminder_date, r.reminder_time""",
        (session["user_id"],)
    ).fetchall()
    from flask import jsonify
    return jsonify([dict(row) for row in rows])


@bp.route("/health-tips")
def health_tips():
    tips=[
      ("Follow professional instructions","Use medicines according to the directions from your healthcare professional."),
      ("Keep a medicine list","Record names and instructions so you can discuss them with a pharmacist or clinician."),
      ("Store medicines safely","Keep medicines in their original packaging and follow label storage directions."),
      ("Ask when unsure","If you miss a dose or have a concern, ask a pharmacist or healthcare professional."),
      ("Attend check-ups","Use appointments to review your care plan and ask questions.")
    ]
    return render_template("tips.html",tips=tips)


@bp.route("/api/chat", methods=["POST"])
def medicine_ai_chat():
    """Safe, short-turn AI assistant for MediCare medicine information."""
    from flask import jsonify
    import os
    from openai import OpenAI

    if not os.environ.get("OPENAI_API_KEY"):
        return jsonify({"error": "The AI assistant is not configured yet. Please add the API key in the server settings."}), 503

    payload = request.get_json(silent=True) or {}
    messages = payload.get("messages")
    if not isinstance(messages, list) or not messages or len(messages) > 10:
        return jsonify({"error": "Please send a valid chat message."}), 400

    safe_messages = []
    for item in messages[-10:]:
        if not isinstance(item, dict) or item.get("role") not in ("user", "assistant"):
            return jsonify({"error": "Invalid chat format."}), 400
        content = item.get("content")
        if not isinstance(content, str) or not content.strip() or len(content) > 1200:
            return jsonify({"error": "Each message must be between 1 and 1200 characters."}), 400
        safe_messages.append({"role": item["role"], "content": content.strip()})

    if safe_messages[-1]["role"] != "user":
        return jsonify({"error": "Please send a user message."}), 400

    instructions = (
        "You are MediCare Assistant, a friendly educational chatbot inside a student medicine-reminder website. "
        "Use clear, simple English or Hinglish matching the user's language. You may answer general questions "
        "and explain medicine names, broad purposes, common label information, and general health concepts. "
        "You are not a doctor and must not diagnose, prescribe, recommend starting/stopping/changing a medicine, "
        "choose a medicine for a person, calculate or suggest a personal dose, or decide whether a drug combination "
        "is safe. For personal treatment, dosing, interactions, pregnancy, allergies, children, or existing conditions, "
        "ask the user to consult a qualified doctor or pharmacist and follow the official package/prescription label. "
        "Do not claim certainty if information varies by brand or country. Do not invent citations or label details. "
        "If the user describes a serious or rapidly worsening symptom, possible overdose, or medication emergency, "
        "tell them to inform a trusted adult immediately and contact local emergency medical services or a poison "
        "information service. Do not ask for passwords, account details, or unnecessary personal health information. "
        "Keep answers concise, kind, and non-alarming. Explain that this is educational information, not medical advice."
    )
    try:
        client = OpenAI(api_key=os.environ["OPENAI_API_KEY"])
        response = client.responses.create(
            model=os.environ.get("OPENAI_MODEL", "gpt-6-luna"),
            instructions=instructions,
            input=safe_messages,
            max_output_tokens=500
        )
        answer = (response.output_text or "").strip()
        if not answer:
            raise RuntimeError("Empty assistant response")
        return jsonify({"reply": answer})
    except Exception:
        current_app.logger.exception("MediCare AI chat request failed")
        return jsonify({"error": "The assistant is temporarily unavailable. Please try again in a moment."}), 502
