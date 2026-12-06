package app.tracker.ai;

import java.util.List;
import java.util.Map;

/** Used when no API key is set. Every call explains that AI is off. */
class DisabledAiClient implements AiClient {

    @Override
    public boolean enabled() { return false; }

    @Override
    public String json(String system, String prompt, Map<String, Object> schema) { throw AiException.off(); }

    @Override
    public String chat(String system, String prompt, List<Tool> tools) { throw AiException.off(); }
}
