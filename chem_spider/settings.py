# chem_spider/settings.py
# Scrapy settings for chem_spider project

import os
import warnings
from pathlib import Path

from dotenv import load_dotenv

BOT_NAME = "chem_spider"

# Load chem_spider/.env only. Never load .env.spider.example at runtime — it
# only contains placeholder values and must not silently configure the spider.
# To set up local configuration:
#   1. cp chem_spider/.env.spider.example chem_spider/.env
#   2. fill in real values in chem_spider/.env (gitignored)
# A missing .env is not fatal (e.g. for `scrapy check` / CI); required
# variables are validated below where they are used.
_ENV_FILE = Path(__file__).with_name(".env")
if _ENV_FILE.is_file():
    load_dotenv(_ENV_FILE)

SPIDER_MODULES = ["chem_spider.spiders"]
NEWSPIDER_MODULE = "chem_spider.spiders"

# Obey robots.txt rules
ROBOTSTXT_OBEY = True

# Concurrency and throttling settings
CONCURRENT_REQUESTS = 16
CONCURRENT_REQUESTS_PER_DOMAIN = 8
DOWNLOAD_DELAY = 1
RANDOMIZE_DOWNLOAD_DELAY = 0.5

# AutoThrottle extension
AUTOTHROTTLE_ENABLED = True
AUTOTHROTTLE_START_DELAY = 1
AUTOTHROTTLE_MAX_DELAY = 10
AUTOTHROTTLE_TARGET_CONCURRENCY = 4.0
AUTOTHROTTLE_DEBUG = False

# Default request headers
DEFAULT_REQUEST_HEADERS = {
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,de;q=0.8",
    "User-Agent": "ChemVibe Spider (+https://github.com/Jakob-git-hub/full-stack-chemistry-learning-)",
}

# Enable or disable downloader middlewares
DOWNLOADER_MIDDLEWARES = {
    "chem_spider.middlewares.ChemSpiderDownloaderMiddleware": 543,
}

# Enable or disable spider middlewares
SPIDER_MIDDLEWARES = {
    "chem_spider.middlewares.ChemSpiderSpiderMiddleware": 543,
}

# Enable or disable extensions
EXTENSIONS = {
    "scrapy.extensions.telnet.TelnetConsole": None,
}

# Configure item pipelines
ITEM_PIPELINES = {
    "chem_spider.pipelines.ChemSpiderPipeline": 300,
}

# Enable and configure HTTP caching (disabled by default)
HTTPCACHE_ENABLED = True
HTTPCACHE_EXPIRATION_SECONDS = 86400  # Cache responses for 24 hours
HTTPCACHE_DIR = "httpcache"
HTTPCACHE_IGNORE_HTTP_CODES = [500, 502, 503, 504, 400, 403, 404]
HTTPCACHE_STORAGE = "scrapy.extensions.httpcache.FilesystemCacheStorage"

# Logging
LOG_LEVEL = "INFO"
LOG_FORMAT = "%(asctime)s [%(name)s] %(levelname)s: %(message)s"

# Feed export encoding
FEED_EXPORT_ENCODING = "utf-8"

# Retry settings
RETRY_ENABLED = True
RETRY_TIMES = 3
RETRY_HTTP_CODES = [500, 502, 503, 504, 408, 429]

# Request fingerprinting
REQUEST_FINGERPRINTER_IMPLEMENTATION = "2.7"

# Twisted reactor
TWISTED_REACTOR = "twisted.internet.asyncioreactor.AsyncioSelectorReactor"

# Zyte-specific settings (when deployed to Zyte)
# These are overridden by Zyte's environment when deployed
ZYTE_API_KEY = os.getenv("ZYTE_API_KEY")
ZYTE_API_URL = "https://api.zyte.com/v1/extract"

# Backend API endpoint (your FastAPI backend).
# No fallback URL is provided on purpose: BACKEND_API_URL must be set to your
# own backend. When unset, the pipeline logs a warning and skips the backend
# POST instead of sending data to a hardcoded/default host.
BACKEND_API_URL = os.getenv("BACKEND_API_URL")
SPIDER_API_KEY = os.getenv("SPIDER_API_KEY")

if not BACKEND_API_URL:
    warnings.warn(
        "BACKEND_API_URL environment variable is required; see .env.spider.example "
        "(copy it to .env and fill in your backend URL). "
        "The spider will scrape but skip POSTing to the backend until it is set.",
        stacklevel=2,
    )
