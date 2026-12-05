// 📡 Signals → https://194-242-56-10.sslip.io/m/gh
export function renderMethod(root) {
  root.innerHTML = `<div class="view-head"><h2>Method</h2>
    <p>What the platform predicts, how it was built and tested, and where it stops being reliable.</p></div>
    <div class="panel prose">
      <h3>What it predicts</h3>
      <p>Deadpool AI predicts <strong>severe distress</strong>: a startup that laid off more than half of its peak headcount. In the training data every such startup ended either closed (61%) or in a fire sale (39%). Closure on its own turned out to be unpredictable outside that group, so the platform predicts distress and derives the closing chance from it.</p>
      <h3>Data</h3>
      <p>The Global Tech and AI Startups dataset (Kaggle): 24,999 startups after removing one repeated company ID. The model was trained on 18,749 and tested once on 6,250 startups it never saw.</p>
      <h3>Features</h3>
      <p>Funding, ARR, monthly burn and runway, seven engineered ratios (for example burn against funding and revenue against burn), company age, funding stage, investor tier, domain and AI adoption. <strong>Layoff information is never used for the risk score</strong>, so the score works as an early warning rather than a post-failure detector.</p>
      <h3>Model</h3>
      <p>A HistGradientBoosting classifier with balanced class weights, calibrated with sigmoid scaling so that predicted probabilities match observed rates. Six models were benchmarked with 5-fold cross-validation and were nearly tied, so the scikit-learn-native one was chosen.</p>
      <h3>Risk levels and closing chance</h3>
      <ul><li><strong>Low</strong> below 10%, <strong>Medium</strong> from 10% to 50%, <strong>High</strong> from 50%.</li>
      <li>Closing chance = P(distress) × 61% + (1 − P(distress)) × 15%, using the rates observed in the training data.</li>
      <li>The distress alert appears when layoffs exceed 50% of peak headcount.</li></ul>
      <h3>Scenarios and forecast</h3>
      <p>Each scenario changes your inputs (lower burn with the same cash, or new capital to reach a target runway) and re-scores the startup with the same model. The 12-month projection shrinks the runway by one month per month. It is illustrative, not a prediction of dates.</p>
      <h3>AI advisor</h3>
      <p>A language model on Groq writes the advice. The server builds the prompt from your validated inputs, the model's assessment, the scenario table and a short list of dataset facts, and instructs the model to use only those numbers. The API key stays on the server. The advisor does not score anything.</p>
      <h3>Limits</h3>
      <ul><li>The estimates describe patterns in one dataset. Some patterns are unusually clean, which suggests rules built into the data, so real-world results can differ.</li>
      <li>The model knows nothing about your product, team quality, customers or market.</li>
      <li>Whether a distressed startup closes or is sold cannot be told apart in this data.</li>
      <li>Recommendations are general guidance, not financial advice.</li></ul>
      <h3>API</h3>
      <p>The platform runs on a FastAPI service. Interactive documentation is at <a href="/api/docs" target="_blank" rel="noopener">/api/docs</a>: <code>POST /api/assess</code>, <code>POST /api/scenarios</code>, <code>POST /api/advisor</code>, <code>GET /api/dashboard</code>, <code>GET /api/health</code>.</p>
    </div>`;
}
