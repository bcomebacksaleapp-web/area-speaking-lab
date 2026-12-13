# LOCKED design (approved 2026-12-13) — keep layout/colors/emoji as is. Re-render: python3 richmenu_render.py
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":2500,"height":1686})
    pg.goto("file://"+os.path.abspath("richmenu.html")); pg.wait_for_timeout(1200)
    pg.screenshot(path="richmenu.png"); b.close()
