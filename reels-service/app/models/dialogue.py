from sqlalchemy import Column, BigInteger, Integer, SmallInteger, ForeignKey, DateTime, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.db.session import Base


class Dialogue(Base):
    """SQLAlchemy model for the dialogues table."""
    
    __tablename__ = "dialogues"

    id = Column(BigInteger, primary_key=True, index=True)
    language_id = Column(Integer, ForeignKey("languages.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    # Precomputed snapshot of this dialogue's full sentence list (text, every
    # translation across all languages, tokens/words), populated once at
    # reel-creation time - see ReelCreationService.create_with_dialogue.
    # Read directly (no query) by ReelService.build_dialogue_response.
    sentences_json = Column(JSONB, nullable=True)

    # Relationships
    language = relationship("Language", lazy="joined")
    sentences = relationship("DialogueSentence", back_populates="dialogue", lazy="selectin", order_by="DialogueSentence.position")


class DialogueToken(Base):
    """SQLAlchemy model for the dialogue_tokens table: a word link set by
    hand for one reel. Goes before the sentence_tokens row at the same
    position, which every reel with the same line shares."""

    __tablename__ = "dialogue_tokens"

    id = Column(BigInteger, primary_key=True)
    dialogue_id = Column(BigInteger, ForeignKey("dialogues.id"), nullable=False)
    sentence_id = Column(BigInteger, ForeignKey("sentences.id"), nullable=False)
    position = Column(SmallInteger, nullable=False)
    # Empty: the link was removed by hand
    word_id = Column(Integer, ForeignKey("words.id"), nullable=True)
    # The full form ("برای من" for "برام") written by hand. Empty text: removed
    # by hand. None: not touched, so the one of backfill_tokens.py counts.
    expanded = Column(Text, nullable=True)


class DialogueSentence(Base):
    """SQLAlchemy model for the dialogue_sentences table."""
    
    __tablename__ = "dialogue_sentences"

    id = Column(BigInteger, primary_key=True, index=True)
    dialogue_id = Column(BigInteger, ForeignKey("dialogues.id"), nullable=False)
    sentence_id = Column(BigInteger, ForeignKey("sentences.id"), nullable=False)
    position = Column(SmallInteger, nullable=False)
    start_time_ms = Column(Integer, nullable=True)
    end_time_ms = Column(Integer, nullable=True)

    # Relationships
    dialogue = relationship("Dialogue", back_populates="sentences")
    sentence = relationship("Sentence", lazy="joined")
