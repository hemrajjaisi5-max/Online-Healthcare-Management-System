from flask import Flask
from config import Config
from database import close_db, init_db

def create_app():
    app=Flask(__name__)
    app.config.from_object(Config)
    from routes import bp
    app.register_blueprint(bp)
    app.teardown_appcontext(close_db)
    with app.app_context():
        init_db()
    return app

app=create_app()
if __name__=="__main__":
    app.run(debug=True)
