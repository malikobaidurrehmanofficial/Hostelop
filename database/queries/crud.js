const c = db.getSiblingDB("hostel_management").academicDemoCrud;
c.deleteMany({});
c.insertOne({
  roomNumber: "Q-101",
  capacity: 2,
  facilities: ["desk", "wardrobe"],
  nested: { floor: 1 },
  schemaVersion: 1,
});
c.insertMany([
  { roomNumber: "Q-102", capacity: 1 },
  { roomNumber: "Q-103", capacity: 3 },
]);
printjson(
  c
    .find(
      { capacity: { $gte: 2 } },
      { projection: { roomNumber: 1, capacity: 1 } },
    )
    .sort({ capacity: -1 })
    .skip(0)
    .limit(10)
    .toArray(),
);
c.updateOne(
  { roomNumber: "Q-101" },
  {
    $set: { "nested.floor": 2 },
    $push: { facilities: "window" },
    $inc: { capacity: 0 },
  },
);
c.updateOne({ roomNumber: "Q-101" }, { $addToSet: { facilities: "desk" } });
c.updateMany({ capacity: { $lt: 2 } }, { $set: { small: true } });
c.updateOne(
  { roomNumber: "Q-999" },
  { $setOnInsert: { capacity: 1 }, $set: { schemaVersion: 1 } },
  { upsert: true },
);
c.replaceOne(
  { roomNumber: "Q-103" },
  { roomNumber: "Q-103", capacity: 3, schemaVersion: 2 },
);
c.bulkWrite([
  {
    updateOne: {
      filter: { roomNumber: "Q-101" },
      update: { $unset: { small: "" } },
    },
  },
  { deleteOne: { filter: { roomNumber: "Q-999" } } },
]);
print(
  "CRUD, projection, sorting, pagination, upsert and bulkWrite demonstrated.",
);
