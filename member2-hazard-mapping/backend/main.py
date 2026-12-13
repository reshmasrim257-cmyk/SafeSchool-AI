
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
import uuid

import models
import schemas
from database import engine, get_db


# Create database tables
models.Base.metadata.create_all(bind=engine)


app = FastAPI(title="SafeSchool AI Hazard API")


# Allow frontend to communicate with backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Home
@app.get("/")
def home():
    return {
        "message": "SafeSchool AI Hazard API is running"
    }


# Get all hazard reports
@app.get("/hazards", response_model=list[schemas.HazardResponse])
def get_hazards(db: Session = Depends(get_db)):
    return db.query(models.Hazard).order_by(
        models.Hazard.created_at.desc()
    ).all()


# Get active hazards with 3D campus coordinates
@app.get("/hazards/active", response_model=list[schemas.HazardResponse])
def get_active_hazards(db: Session = Depends(get_db)):
    return db.query(models.Hazard).filter(
        models.Hazard.status.in_(["Reported", "Verified"]),
        models.Hazard.campus_x.isnot(None),
        models.Hazard.campus_y.isnot(None),
        models.Hazard.campus_z.isnot(None)
    ).order_by(
        models.Hazard.created_at.desc()
    ).all()


# Get active hazards with GPS coordinates
@app.get(
    "/hazards/active-gps",
    response_model=list[schemas.HazardResponse]
)
def get_active_gps_hazards(db: Session = Depends(get_db)):
    return db.query(models.Hazard).filter(
        models.Hazard.status.in_(["Reported", "Verified"]),
        (models.Hazard.latitude != 0) |
        (models.Hazard.longitude != 0)
    ).order_by(
        models.Hazard.created_at.desc()
    ).all()


# Create a new hazard report
@app.post("/hazards", response_model=schemas.HazardResponse)
def create_hazard(
    hazard: schemas.HazardCreate,
    db: Session = Depends(get_db)
):
    new_hazard = models.Hazard(
        id=str(uuid.uuid4()),
        **hazard.model_dump()
    )

    db.add(new_hazard)
    db.commit()
    db.refresh(new_hazard)

    return new_hazard


# Update hazard status
@app.patch(
    "/hazards/{hazard_id}/status",
    response_model=schemas.HazardResponse
)
def update_hazard_status(
    hazard_id: str,
    update: schemas.HazardStatusUpdate,
    db: Session = Depends(get_db)
):
    hazard = db.query(models.Hazard).filter(
        models.Hazard.id == hazard_id
    ).first()

    if not hazard:
        raise HTTPException(
            status_code=404,
            detail="Hazard not found"
        )

    hazard.status = update.status

    db.commit()
    db.refresh(hazard)

    return hazard


# Delete a hazard report
@app.delete("/hazards/{hazard_id}")
def delete_hazard(
    hazard_id: str,
    db: Session = Depends(get_db)
):
    hazard = db.query(models.Hazard).filter(
        models.Hazard.id == hazard_id
    ).first()

    if not hazard:
        raise HTTPException(
            status_code=404,
            detail="Hazard not found"
        )

    db.delete(hazard)
    db.commit()

    return {
        "message": "Hazard deleted successfully"
    }
