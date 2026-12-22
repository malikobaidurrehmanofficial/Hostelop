const finance=db.getSiblingDB('hostel_management'); const analytics=db.getSiblingDB('hostel_management');
finance.paymentBuckets.updateOne({_id:'example:2026-12'},{$set:{studentId:'example',month:'2026-12',payments:[{amount:1000,paidAt:new Date()}],totalAmount:1000}}, {upsert:true});
analytics.hostelStats.replaceOne({_id:'example-dashboard'},{_id:'example-dashboard',reviewCount:4,averageRating:4.25,refreshedAt:new Date(),schemaVersion:1},{upsert:true});
analytics.reportingProjections.replaceOne({_id:'example-recent-reviews'},{_id:'example-recent-reviews',items:[{rating:5,comment:'Clean'}],updatedAt:new Date()},{upsert:true});
print('Bucket, Computed and Subset examples written. Polymorphic staff and Extended Reference documents are in hostel_management.staff and hostel_management.allocations.');
