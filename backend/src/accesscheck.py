from pydantic import BaseModel, ConfigDict, Field

class AccessCheckRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    card_id: str = Field(min_length=4, max_length=64)
    room_code: str = Field(min_length=2, max_length=32)