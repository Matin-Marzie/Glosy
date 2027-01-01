from pydantic import BaseModel
from typing import Optional


class WordResponse(BaseModel):
    """Schema for word data in API responses."""
    
    id: int
    written_form: str
    part_of_speech: Optional[str] = None # Todo: part_of_speech has been move to sentence_tokens table and must be removed from here
    article: Optional[str] = None
    audio_url: Optional[str] = None
    image_url: Optional[str] = None

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    """Schema for sentence token data in API responses."""
    
    id: int
    position: int # "position" will be renamed to "order"
    part_of_speech: Optional[str] = None
    word: WordResponse
    # The word's full form: "مادر من" for "مادرم". Written by the creator
    # (dialogue_tokens.expanded; empty if they removed it), or found by
    # scripts/reels/backfill_tokens.py when it strips a Farsi possessive
    # suffix, and then stored only in dialogues.sentences_json.
    expanded: Optional[str] = None
    # A dictionary word with the same spelling, matched by the app when the
    # subtitles were saved. Kept only in dialogues.sentences_json, until
    # backfill_tokens.py or the creator links the word.
    suggested: bool = False

    class Config:
        from_attributes = True
