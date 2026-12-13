
from sqlalchemy import Column, String, Float, DateTime, Text
from sqlalchemy.sql import func
from database import Base


class Hazard(Base):
    __tablename__ = "hazards"

    id = Column(String, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    type = Column(String(50), nullable=False)
    severity = Column(String(20), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    description = Column(Text, nullable=True)
    campus_x = Column(Float, nullable=True)
    campus_y = Column(Float, nullable=True)
    campus_z = Column(Float, nullable=True)
    status = Column(String(30), default="Reported", nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
