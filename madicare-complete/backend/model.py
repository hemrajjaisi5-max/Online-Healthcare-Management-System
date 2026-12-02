from werkzeug.security import generate_password_hash, check_password_hash
from database import get_db

def create_user(name, email, password):
    get_db().execute("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)",
                     (name, email.lower(), generate_password_hash(password)))
    get_db().commit()

def authenticate_user(email, password):
    user = get_db().execute("SELECT * FROM users WHERE email=?", (email.lower(),)).fetchone()
    return user if user and check_password_hash(user["password_hash"], password) else None
