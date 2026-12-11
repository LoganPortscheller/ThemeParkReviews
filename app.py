from functools import wraps

from flask import Flask, jsonify, request
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import CheckConstraint, func

app = Flask(__name__)
app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///coasters.db"
app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {"isolation_level": "SERIALIZABLE"}
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

db = SQLAlchemy(app)


def transactional(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        with db.session.begin():
            return view(*args, **kwargs)

    return wrapped


class Park(db.Model):
    park_id = db.Column(db.Integer, primary_key = True)
    name = db.Column(db.String(150), nullable = False)
    address = db.Column(db.String(150), nullable = False)


class Ride(db.Model):
    ride_id = db.Column(db.Integer, primary_key = True)
    name = db.Column(db.String(150), nullable = False)
    park_id = db.Column(
        db.Integer, db.ForeignKey("park.park_id"), nullable = False, index = True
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
        db.Integer, db.ForeignKey("user.user_id"), nullable = False, index = True
    )
    ride_id = db.Column(
        db.Integer, db.ForeignKey("ride.ride_id"), nullable = False
    )
    user = db.relationship("User", backref = "reviews")
    ride = db.relationship("Ride", backref = "reviews")

    __table_args__ = (
        CheckConstraint("rating BETWEEN 1 AND 5", name = "valid_rating"),
        db.Index("ix_review_ride_rating", "ride_id", "rating"),
    )

@app.cli.command("init-db")
def init_db():
    db.create_all()
    for table in db.metadata.tables.values():
        for index in table.indexes:
            index.create(bind=db.engine, checkfirst=True)
    print("Database tables and indexes are up to date.")


def request_data():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def text_input(data, field, max_length=None):
    value = data.get(field)
    if not isinstance(value, str):
        return None
    value = value.strip()
    if not value or (max_length is not None and len(value) > max_length):
        return None
    return value


# Gets Park tables
@app.get("/api/parks")
@transactional
def get_parks():
    parks = Park.query.order_by(Park.park_id).all()
    return jsonify(
        [
            {
                "park_id": park.park_id,
                "name": park.name,
                "address": park.address,
                "average_rating": average_park_rating(park.park_id),
            }
            for park in parks
        ]
    )

# Returns average rating of the given park ID
def average_park_rating(park_id):
    average = (
        db.session.query(func.avg(Review.rating))
        .join(Ride, Review.ride_id == Ride.ride_id)
        .filter(Ride.park_id == park_id)
        .scalar()
    )
    return round(float(average), 1) if average is not None else None

# Creates new Park tuple
@app.post("/api/parks")
@transactional
def create_park():
    data = request_data()
    name = text_input(data, "name", 150)
    address = text_input(data, "address", 150)
    if not name or not address:
        return jsonify({"error": "Name and address are required (150 characters maximum)."}), 400

    park = Park(name=name, address=address)
    db.session.add(park)
    db.session.flush()
    return (
        jsonify(
            {
                "park_id": park.park_id,
                "name": park.name,
                "address": park.address,
                "average_rating": average_park_rating(park.park_id),
            }
        ),
        201,
    )

# Updates existing park table
@app.put("/api/parks/<int:park_id>")
@transactional
def update_park(park_id):
    park = db.get_or_404(Park, park_id)
    data = request_data()
    name = text_input(data, "name", 150)
    address = text_input(data, "address", 150)
    if not name or not address:
        return jsonify({"error": "Name and address are required (150 characters maximum)."}), 400

    park.name = name
    park.address = address
    return jsonify(
        {
            "park_id": park.park_id,
            "name": park.name,
            "address": park.address,
            "average_rating": average_park_rating(park.park_id),
        }
    )

# Deletes an existing Park tuple
@app.delete("/api/parks/<int:park_id>")
@transactional
def delete_park(park_id):
    park = db.get_or_404(Park, park_id)
    if Ride.query.filter_by(park_id=park_id).first():
        return jsonify({"error": "Delete this park's rides first."}), 409
    db.session.delete(park)
    return "", 204


# Serialize functions
def serialize_ride(ride):
    return {
        "ride_id": ride.ride_id,
        "name": ride.name,
        "park_id": ride.park_id,
        "park_name": ride.park.name,
    }

def serialize_user(user):
    return {"user_id": user.user_id, "username": user.username}

def serialize_review(review):
    return {
        "review_id": review.review_id,
        "rating": review.rating,
        "comment": review.comment,
        "user_id": review.user_id,
        "username": review.user.username,
        "ride_id": review.ride_id,
        "ride_name": review.ride.name,
    }


# Gets Ride table
@app.get("/api/rides")
@transactional
def get_rides():
    return jsonify([serialize_ride(ride) for ride in Ride.query.order_by(Ride.ride_id)])

# Creates new Ride tuple
@app.post("/api/rides")
@transactional
def create_ride():
    data = request_data()
    name = text_input(data, "name", 150)
    park_id = data.get("park_id")
    if not name or type(park_id) is not int:
        return jsonify({"error": "Name and park are required."}), 400
    if not db.session.get(Park, park_id):
        return jsonify({"error": "Selected park does not exist."}), 400
    ride = Ride(name=name, park_id=park_id)
    db.session.add(ride)
    db.session.flush()
    return jsonify(serialize_ride(ride)), 201

# Updates existing Ride tuple
@app.put("/api/rides/<int:ride_id>")
@transactional
def update_ride(ride_id):
    ride = db.get_or_404(Ride, ride_id)
    data = request_data()
    name = text_input(data, "name", 150)
    park_id = data.get("park_id")
    if not name or type(park_id) is not int:
        return jsonify({"error": "Name and park are required."}), 400
    if not db.session.get(Park, park_id):
        return jsonify({"error": "Selected park does not exist."}), 400
    ride.name, ride.park_id = name, park_id
    return jsonify(serialize_ride(ride))


# Deletes existing Ride tuple
@app.delete("/api/rides/<int:ride_id>")
@transactional
def delete_ride(ride_id):
    ride = db.get_or_404(Ride, ride_id)
    if Review.query.filter_by(ride_id=ride_id).first():
        return jsonify({"error": "Delete this ride's reviews first."}), 409
    db.session.delete(ride)
    return "", 204


# Gets User table
@app.get("/api/users")
@transactional
def get_users():
    return jsonify([serialize_user(user) for user in User.query.order_by(User.user_id)])


# Creates new User tuple
@app.post("/api/users")
@transactional
def create_user():
    username = text_input(request_data(), "username", 80)
    if not username:
        return jsonify({"error": "Username is required (80 characters maximum)."}), 400
    if User.query.filter_by(username=username).first():
        return jsonify({"error": "Username already exists."}), 409
    user = User(username=username)
    db.session.add(user)
    db.session.flush()
    return jsonify(serialize_user(user)), 201


# Updates existing User tuple
@app.put("/api/users/<int:user_id>")
@transactional
def update_user(user_id):
    user = db.get_or_404(User, user_id)
    username = text_input(request_data(), "username", 80)
    if not username:
        return jsonify({"error": "Username is required (80 characters maximum)."}), 400
    duplicate = User.query.filter(User.username == username, User.user_id != user_id).first()
    if duplicate:
        return jsonify({"error": "Username already exists."}), 409
    user.username = username
    return jsonify(serialize_user(user))


# Deletes existing User tuple
@app.delete("/api/users/<int:user_id>")
@transactional
def delete_user(user_id):
    user = db.get_or_404(User, user_id)
    if Review.query.filter_by(user_id=user_id).first():
        return jsonify({"error": "Delete this user's reviews first."}), 409
    db.session.delete(user)
    return "", 204


# Gets Review table
@app.get("/api/reviews")
@transactional
def get_reviews():
    return jsonify([serialize_review(review) for review in Review.query.order_by(Review.review_id)])


def review_values(data):
    rating = data.get("rating")
    comment = text_input(data, "comment")
    user_id, ride_id = data.get("user_id"), data.get("ride_id")
    if type(rating) is not int or not 1 <= rating <= 5 or not comment:
        return None, "Rating (1-5) and comment are required."
    if type(user_id) is not int or type(ride_id) is not int:
        return None, "User and ride are required."
    if not db.session.get(User, user_id) or not db.session.get(Ride, ride_id):
        return None, "Selected user or ride does not exist."
    return (rating, comment, user_id, ride_id), None


# Creates Review tuple
@app.post("/api/reviews")
@transactional
def create_review():
    values, error = review_values(request_data())
    if error:
        return jsonify({"error": error}), 400
    review = Review(rating=values[0], comment=values[1], user_id=values[2], ride_id=values[3])
    db.session.add(review)
    db.session.flush()
    return jsonify(serialize_review(review)), 201

# Updates existing Review tuple
@app.put("/api/reviews/<int:review_id>")
@transactional
def update_review(review_id):
    review = db.get_or_404(Review, review_id)
    values, error = review_values(request_data())
    if error:
        return jsonify({"error": error}), 400
    review.rating, review.comment, review.user_id, review.ride_id = values
    return jsonify(serialize_review(review))


# Deletes existing Review tuple
@app.delete("/api/reviews/<int:review_id>")
@transactional
def delete_review(review_id):
    review = db.get_or_404(Review, review_id)
    db.session.delete(review)
    return "", 204


@app.route("/")
def helloWorld():
    return "Hello World!"

if __name__ == "__main__":
    app.run()