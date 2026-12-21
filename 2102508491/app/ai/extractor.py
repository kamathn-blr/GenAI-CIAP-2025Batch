import json
import time
from typing import List, Optional
from datetime import datetime
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.logging import logger
from app.models.entities import PromptRun
from app.models.schemas import UnifiedMessage, ExtractedItem, ExtractionResponse
from app.ai.prompts import EXTRACTION_SYSTEM_PROMPT, USER_PROMPT_TEMPLATE
from app.ai.providers import BaseLLMProvider, LocalSmartExtractor, GeminiProvider, AnthropicProvider
from app.ai.date_resolver import cross_check_extracted_date

class AIExtractor:
    def __init__(self, provider: Optional[BaseLLMProvider] = None):
        self.provider = provider or self._resolve_provider()

    def _resolve_provider(self) -> BaseLLMProvider:
        """Resolve LLM provider based on settings and available API keys."""
        prov = settings.LLM_PROVIDER.lower()
        if prov == "gemini" or (prov == "auto" and settings.GEMINI_API_KEY):
            logger.info("Using GeminiProvider for AI Extraction")
            return GeminiProvider(settings.GEMINI_API_KEY, settings.LLM_MODEL)
        elif prov == "anthropic" or (prov == "auto" and settings.ANTHROPIC_API_KEY):
            logger.info("Using AnthropicProvider for AI Extraction")
            return AnthropicProvider(settings.ANTHROPIC_API_KEY)
        else:
            logger.info("Using LocalSmartExtractor (offline rule+heuristics engine)")
            return LocalSmartExtractor()

    def extract_deadlines(
        self,
        db: Session,
        msg: UnifiedMessage,
        context_data: dict
    ) -> List[ExtractedItem]:
        """
        Extract structured items from message and context (PDF Section 9).
        Enforces schema validation, date cross-checks, and logs prompt run.
        """
        system_prompt = EXTRACTION_SYSTEM_PROMPT.format(
            now_iso=context_data["now_iso"],
            weekday=context_data["weekday"],
            tz=context_data["tz"]
        )

        user_prompt = USER_PROMPT_TEMPLATE.format(
            open_tasks_json=json.dumps(context_data.get("open_tasks", [])),
            context=context_data.get("context_str", "None"),
            message=context_data.get("clean_target_text", msg.text),
            file_text=context_data.get("file_text", "None")
        )

        start_time = time.time()
        raw_output = {}
        error_msg = None

        try:
            raw_output = self.provider.extract(system_prompt, user_prompt)
        except Exception as e:
            logger.error(f"Error calling LLM provider: {e}")
            error_msg = str(e)
            # Fallback to LocalSmartExtractor if external LLM failed
            if not isinstance(self.provider, LocalSmartExtractor):
                logger.info("Falling back to LocalSmartExtractor after API error")
                raw_output = LocalSmartExtractor().extract(system_prompt, user_prompt)

        latency_ms = int((time.time() - start_time) * 1000)

        # Validate with Pydantic
        extracted_items: List[ExtractedItem] = []
        try:
            validated = ExtractionResponse.model_validate(raw_output)
            extracted_items = validated.items
        except Exception as ve:
            logger.error(f"Schema validation error on LLM output: {ve}. Raw: {raw_output}")
            extracted_items = []

        now_dt = datetime.fromisoformat(context_data["now_iso"])

        # Date cross-check and refinement (PDF Section 9.4)
        for item in extracted_items:
            final_dt, conf_factor, date_ambiguities = cross_check_extracted_date(
                item.due_datetime,
                item.source_quote or item.title,
                now_dt,
                context_data["tz"]
            )
            if final_dt:
                item.due_datetime = final_dt.isoformat()
            item.confidence = round(item.confidence * conf_factor, 2)
            if date_ambiguities:
                item.ambiguities.extend(date_ambiguities)

        # Log prompt run into DB (PDF Section 13 & 18.3)
        try:
            prompt_run = PromptRun(
                message_id=msg.id,
                prompt_version="v1.0",
                model=getattr(self.provider, "model", "local-smart"),
                tokens=len(system_prompt) // 4 + len(user_prompt) // 4,
                latency_ms=latency_ms,
                output_json=json.dumps({"items": [i.model_dump() for i in extracted_items]})
            )
            db.add(prompt_run)
            db.commit()
        except Exception as log_err:
            logger.warning(f"Failed to record prompt run log: {log_err}")

        return extracted_items
