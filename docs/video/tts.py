import asyncio, json, sys, edge_tts
V = sys.argv[1]
async def main():
    for s in json.load(open(f"{V}/script.json", encoding="utf-8")):
        await edge_tts.Communicate(s["text"], "en-US-AndrewMultilingualNeural", rate="+4%").save(f"{V}/audio/{s['id']}.mp3")
        print("ok", s["id"])
asyncio.run(main())
