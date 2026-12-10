from pydantic import BaseModel, ConfigDict, Field

class CreateRoom(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    code: str = Field(min_length=2, max_length=32)
    name: str = Field(min_length=2, max_length=100)
    min_access_level: int = Field(ge=1, le=5, default=1)
    is_active: bool = True

class UpdateRoom(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=2, max_length=100)
    min_access_level: int = Field(ge=1, le=5, default=1)
    is_active: bool