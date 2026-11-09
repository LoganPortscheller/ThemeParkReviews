from flask import Flask, jsonify, request
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import CheckConstraint

app = Flask(__name__)
app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///coasters.db"
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

db = SQLAlchemy(app)

class Park(db.Model):
    park_id = db.Column(db.Integer, primary_key = True)
    name = db.Column(db.String(150), nullable = False)
    address = db.Column(db.String(150), nullable = False)


class Ride(db.Model):
    ride_id = db.Column(db.Integer, primary_key = True)
    name = db.Column(db.String(150), nullable = False)
    park_id = db.Column(
        db.Integer, db.ForeignKey("park.park_id"), nullable = False
    )
    park = db.relationship("Park", backref = "rides")

class User(db.Model):
    user_id = db.Column(db.Integer, primary_key = True)
    username = db.Column(db.String(80), unique = True, nullable = False)


class Review(db.Model):
    review_id = db.Column(db.Integer, primary_key = True)
    rating = db.Column(db.Integer, nullable = False)
    comment = db.Column(db.Text, nullable = False)
    user_id = db.Column(
        db.Integer, db.ForeignKey("user.user_id"), nullable = False
    )
    ride_id = db.Column(
        db.Integer, db.ForeignKey("ride.ride_id"), nullable = False
    )
    user = db.relationship("User", backref = "reviews")
    ride = db.relationship("Ride", backref = "reviews")

    __table_args__ = (
        CheckConstraint("rating BETWEEN 1 AND 5", name = "valid_rating"),
    )

@app.cli.command("init-db")
def init_db():
    db.create_all()
    print("Database tables created.")


@app.get("/api/parks")
def get_parks():
    parks = Park.query.order_by(Park.park_id).all()
    return jsonify(
        [
            {"park_id": park.park_id, "name": park.name, "address": park.address}
            for park in parks
        ]
    )


@app.post("/api/parks")
def create_park():
    data = request.get_json(silent=True) or {}
    name = data.get("name", "").strip()
    address = data.get("address", "").strip()
    if not name or not address:
        return jsonify({"error": "Name and address are required."}), 400

    park = Park(name=name, address=address)
    db.session.add(park)
    db.session.commit()
    return (
        jsonify(
            {"park_id": park.park_id, "name": park.name, "address": park.address}
        ),
        201,
    )


@app.put("/api/parks/<int:park_id>")
def update_park(park_id):
    park = db.get_or_404(Park, park_id)
    data = request.get_json(silent=True) or {}
    name = data.get("name", "").strip()
    address = data.get("address", "").strip()
    if not name or not address:
        return jsonify({"error": "Name and address are required."}), 400

    park.name = name
    park.address = address
    db.session.commit()
    return jsonify(
        {"park_id": park.park_id, "name": park.name, "address": park.address}
    )


@app.delete("/api/parks/<int:park_id>")
def delete_park(park_id):
    park = db.get_or_404(Park, park_id)
    db.session.delete(park)
    db.session.commit()
    return "", 204


@app.route("/")
def helloWorld():
    return "Hello World!"

if __name__ == "__main__":
    app.run()