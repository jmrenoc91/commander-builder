import json,urllib.request,time
names=["Prosper, Tome-Bound","Ragavan, Nimble Pilferer","Dockside Extortionist","Pitiless Plunderer","Professional Face-Breaker","Big Score","Unexpected Windfall","Helm of the Host","Custodi Lich","Caves of Chaos Adventurer","Acererak the Archlich","Bitterblossom","Grave Titan","Revel in Riches","Black Market Connections","Sol Ring","Arcane Signet","Mahadi, Emporium Master","Tireless Tracker","Feed the Swarm"]
req=urllib.request.Request("https://api.scryfall.com/cards/collection",data=json.dumps({"identifiers":[{"name":n} for n in names]}).encode(),headers={"Content-Type":"application/json","User-Agent":"cb-mock/1","Accept":"application/json"})
d=json.load(urllib.request.urlopen(req))
json.dump(d["data"],open("cards.json","w"))
ids=set()
for c in d["data"]:
  t=[(p["name"],p["component"],p["type_line"]) for p in c.get("all_parts",[]) if p["component"]=="token" or "Dungeon" in p["type_line"] or p["name"] in("The Monarch","The Initiative")]
  print(c["name"],c["set"],t)
  ids|={p["id"] for p in c.get("all_parts",[]) if p["component"]=="token" or p["name"] in("The Monarch","The Initiative") or "Dungeon" in p["type_line"]}
req=urllib.request.Request("https://api.scryfall.com/cards/collection",data=json.dumps({"identifiers":[{"id":i} for i in ids]}).encode(),headers={"Content-Type":"application/json","User-Agent":"cb-mock/1","Accept":"application/json"})
t=json.load(urllib.request.urlopen(req))["data"]
json.dump(t,open("tokens.json","w"))
for x in t: print(" T",x["name"],x["type_line"],x.get("power"),x.get("toughness"),x["layout"],x["oracle_id"],x.get("image_uris",{}).get("art_crop") is not None)
