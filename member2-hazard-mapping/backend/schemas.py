
from pydantic import BaseModel, Field
from typing import Optional, Literal
from datetime import datetime


class HazardCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    type: Literal["Fire", "Flood", "Earthquake", "Blocked Road"]
    severity: Literal["Low", "Medium", "High"]
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    description: Optional[str] = None
    campus_x: Optional[float] = None
    campus_y: Optional[float] = None
    campus_z: Optional[float] = None


class HazardResponse(HazardCreate):
    id: str
    status: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class HazardStatusUpdate(BaseModel):
    status: Literal["Reported", "Verified", "Resolved", "False Alarm"]
