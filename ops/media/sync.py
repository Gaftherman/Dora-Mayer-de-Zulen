"""Replicate editor-approved photo derivatives into a dedicated private R2 bucket."""
import os
import re
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

import boto3
import pymysql
import requests
from PIL import Image

from prepare import prepare

Image.MAX_IMAGE_PIXELS = 28_000_000

def replicate(db, objects, bucket, post):
    post_id = post["post_id"]
    if not re.fullmatch(r"[0-9]+_[0-9]+", post_id):
        raise ValueError("Invalid post identifier")
    version = os.environ["GRAPH_VERSION"]
    if not re.fullmatch(r"v[0-9]+\.[0-9]+", version):
        raise ValueError("Invalid Graph API version")
    metadata = requests.get(f"https://graph.facebook.com/{version}/{post_id}",
        params={"fields":"full_picture"}, headers={"Authorization":"Bearer "+os.environ["PAGE_TOKEN"]}, timeout=(3,8))
    metadata.raise_for_status()
    url = metadata.json().get("full_picture","")
    host = urlsplit(url)
    if host.scheme != "https" or not (host.hostname or "").endswith(".fbcdn.net"):
        return
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "photo.jpg"
        with requests.get(url, stream=True, timeout=(3,8), allow_redirects=False) as response:
            if response.status_code != 200: return
            with source.open("wb") as output:
                for part in response.iter_content(65536):
                    if output.tell() + len(part) > 12_000_000:
                        raise ValueError("Image exceeds byte limit")
                    output.write(part)
        target = Path(folder) / "variants"
        variants = prepare(source,target)
        if not variants: return
        prefix = f"published/{post_id}/{variants[0]['sha256'][:16]}"
        for item in variants:
            ext = Path(item["file"]).suffix[1:]
            objects.upload_file(str(target/item["file"]), bucket, prefix+"/"+item["file"],
                ExtraArgs={"ContentType":"image/"+ext,"CacheControl":"private, no-store"})
        with db.cursor() as cur:
            cur.execute("""INSERT INTO facebook_media VALUES(%s,%s,UTC_TIMESTAMP(),%s,%s)
                ON DUPLICATE KEY UPDATE object_prefix=VALUES(object_prefix),refreshed_at=UTC_TIMESTAMP(),
                width_px=VALUES(width_px),height_px=VALUES(height_px)""",
                (post_id,prefix,variants[0]["width"],variants[0]["height"]))
        db.commit()

def main():
    db = pymysql.connect(host=os.environ["DB_HOST"],user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],database="doramayer",cursorclass=pymysql.cursors.DictCursor)
    bucket = os.environ["R2_BUCKET"]
    objects = boto3.client("s3",endpoint_url=os.environ["R2_ENDPOINT"],region_name="auto")
    with db.cursor() as cur:
        cur.execute("""SELECT f.post_id FROM facebook_snapshot f JOIN facebook_media_approval a USING(post_id)
            WHERE a.approved_until >= UTC_DATE() AND f.checked_at > UTC_TIMESTAMP() - INTERVAL 7 DAY""")
        approved = cur.fetchall()
    for post in approved:
        replicate(db,objects,bucket,post)
    # Bucket is dedicated to school-approved public photos. Purge stale versions.
    with db.cursor() as cur:
        cur.execute("""SELECT m.object_prefix FROM facebook_media m JOIN facebook_snapshot f USING(post_id)
            JOIN facebook_media_approval a USING(post_id) WHERE a.approved_until >= UTC_DATE()
            AND f.checked_at > UTC_TIMESTAMP() - INTERVAL 7 DAY""")
        retained = {row["object_prefix"] for row in cur.fetchall()}
    for page in objects.get_paginator("list_objects_v2").paginate(Bucket=bucket,Prefix="published/"):
        obsolete = [{"Key":o["Key"]} for o in page.get("Contents",[]) if o["Key"].rsplit("/",1)[0] not in retained]
        if obsolete: objects.delete_objects(Bucket=bucket,Delete={"Objects":obsolete})
    db.close()

if __name__ == "__main__":
    main()
