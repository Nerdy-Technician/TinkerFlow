# Monitoring

## Worker health in the app

The sidebar shows whether a worker is online, with the number of queued runs. Hover it for the detail; admins can click through to **Settings → System**, which lists every worker, the pools it takes (`WORKER_LABELS`), when it last checked in and how many runs it has processed.

A worker checks in every 10 seconds and counts as offline after 30 seconds without one. When runs are queued and no worker is online, a red banner appears across the top of every page.

## Prometheus metrics

`GET /metrics` returns metrics in the Prometheus text format.

```yaml
scrape_configs:
  - job_name: tinkerflow
    metrics_path: /metrics
    static_configs:
      - targets: ["tinkerflow.lan:3000"]
    # Only when METRICS_TOKEN is set:
    authorization:
      credentials: your-metrics-token
```

The endpoint holds counts only, never run data, but it is open by default. Set `METRICS_TOKEN` to require `Authorization: Bearer <token>`.

| Metric | Type | Labels | Meaning |
| --- | --- | --- | --- |
| `tinkerflow_runs` | gauge | `status` | Runs kept in the database, by status (`queued`, `running`, `succeeded`, `failed`). |
| `tinkerflow_runs_finished_24h` | gauge | `status` | Runs that finished in the last 24 hours. |
| `tinkerflow_run_seconds_24h` | gauge | `status` | Total run time of those runs, in seconds. Divide by the count above for the average. |
| `tinkerflow_queue_oldest_seconds` | gauge | | How long the oldest queued run has waited. 0 when the queue is empty. |
| `tinkerflow_workers_online` | gauge | | Workers that checked in within 30 seconds. |
| `tinkerflow_pool_workers_online` | gauge | `pool` | Online workers per pool. The default pool has `pool=""`. |
| `tinkerflow_worker_up` | gauge | `worker`, `host`, `pools` | 1 while the worker is checking in, 0 after. |
| `tinkerflow_worker_runs_processed` | counter | `worker`, `host`, `pools` | Runs the worker has processed since it started. Resets on restart. |

Workers that stopped checking in stay listed with `tinkerflow_worker_up 0` so you can alert on them.

### Example alerts

```yaml
groups:
  - name: tinkerflow
    rules:
      - alert: TinkerFlowNoWorker
        expr: tinkerflow_workers_online == 0 and tinkerflow_runs{status="queued"} > 0
        for: 2m
      - alert: TinkerFlowQueueBacklog
        expr: tinkerflow_queue_oldest_seconds > 300
        for: 5m
      - alert: TinkerFlowPoolEmpty
        expr: tinkerflow_pool_workers_online{pool!=""} == 0
        for: 5m
      - alert: TinkerFlowFailures
        expr: tinkerflow_runs_finished_24h{status="failed"} > 10
