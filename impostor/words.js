// Word pairs: close enough that clues overlap, different enough to slip up.
// Each round one word of a pair goes to most players, the other to the impostors (which one is random).
export const CATEGORIES = {
  food: { name: "Food & drink", icon: "🍔", pairs: [
    ["Coffee", "Tea"], ["Pizza", "Burger"], ["Pancake", "Waffle"], ["Butter", "Cheese"], ["Orange", "Lemon"],
    ["Ice cream", "Frozen yogurt"], ["Croissant", "Bagel"], ["Ketchup", "Mustard"], ["Sushi", "Ramen"], ["Honey", "Jam"],
    ["Cookie", "Brownie"], ["Wine", "Beer"], ["Rice", "Pasta"], ["Popcorn", "Chips"], ["Cucumber", "Zucchini"],
    ["Milkshake", "Smoothie"], ["Donut", "Muffin"], ["Salt", "Sugar"], ["Taco", "Burrito"], ["Strawberry", "Raspberry"],
    ["Soup", "Stew"], ["Chocolate", "Caramel"], ["Hot dog", "Sandwich"], ["Peach", "Apricot"],
  ] },
  animals: { name: "Animals", icon: "🐾", pairs: [
    ["Cat", "Dog"], ["Lion", "Tiger"], ["Dolphin", "Shark"], ["Horse", "Donkey"], ["Eagle", "Owl"],
    ["Frog", "Toad"], ["Rabbit", "Hamster"], ["Crocodile", "Lizard"], ["Bee", "Wasp"], ["Penguin", "Seagull"],
    ["Camel", "Giraffe"], ["Butterfly", "Moth"], ["Wolf", "Fox"], ["Octopus", "Jellyfish"], ["Sheep", "Goat"],
    ["Parrot", "Peacock"], ["Mouse", "Rat"], ["Elephant", "Hippo"], ["Snail", "Slug"], ["Chicken", "Duck"],
    ["Bear", "Panda"], ["Spider", "Scorpion"],
  ] },
  places: { name: "Places", icon: "🗺️", pairs: [
    ["Beach", "Swimming pool"], ["Airport", "Train station"], ["Hospital", "Pharmacy"], ["Library", "Bookshop"], ["Cinema", "Theatre"],
    ["Museum", "Art gallery"], ["Restaurant", "Café"], ["Mountain", "Volcano"], ["Desert", "Savanna"], ["School", "University"],
    ["Supermarket", "Market"], ["Hotel", "Hostel"], ["Gym", "Stadium"], ["Church", "Mosque"], ["Zoo", "Aquarium"],
    ["Prison", "Police station"], ["Bakery", "Butcher"], ["Castle", "Palace"], ["Farm", "Garden"], ["Nightclub", "Bar"],
    ["Paris", "London"], ["Cairo", "Istanbul"], ["Office", "Classroom"],
  ] },
  objects: { name: "Everyday objects", icon: "🧰", pairs: [
    ["Fork", "Spoon"], ["Pillow", "Blanket"], ["Pen", "Pencil"], ["Shampoo", "Soap"], ["Umbrella", "Raincoat"],
    ["Watch", "Bracelet"], ["Laptop", "Tablet"], ["Mirror", "Window"], ["Toothbrush", "Comb"], ["Candle", "Lamp"],
    ["Backpack", "Suitcase"], ["Sofa", "Bed"], ["Scissors", "Knife"], ["Glasses", "Sunglasses"], ["Key", "Lock"],
    ["Fridge", "Oven"], ["Sock", "Glove"], ["Wallet", "Purse"], ["Headphones", "Speaker"], ["Hammer", "Screwdriver"],
    ["Ring", "Necklace"], ["Chair", "Stool"], ["Remote control", "Phone"],
  ] },
  jobs: { name: "Jobs", icon: "🧑‍⚕️", pairs: [
    ["Doctor", "Nurse"], ["Pilot", "Flight attendant"], ["Chef", "Waiter"], ["Teacher", "Professor"], ["Police officer", "Firefighter"],
    ["Lawyer", "Judge"], ["Dentist", "Surgeon"], ["Actor", "Singer"], ["Photographer", "Painter"], ["Plumber", "Electrician"],
    ["Farmer", "Gardener"], ["Journalist", "Writer"], ["Hairdresser", "Barber"], ["Soldier", "Spy"], ["Astronaut", "Scientist"],
    ["Mechanic", "Engineer"], ["Taxi driver", "Bus driver"], ["Baker", "Pastry chef"], ["Architect", "Builder"], ["Banker", "Accountant"],
  ] },
  fun: { name: "Sports & hobbies", icon: "⚽", pairs: [
    ["Football", "Rugby"], ["Tennis", "Badminton"], ["Skiing", "Snowboarding"], ["Swimming", "Diving"], ["Chess", "Checkers"],
    ["Guitar", "Violin"], ["Piano", "Drums"], ["Yoga", "Pilates"], ["Boxing", "Karate"], ["Cycling", "Running"],
    ["Fishing", "Hunting"], ["Camping", "Hiking"], ["Karaoke", "Dancing"], ["Poker", "Blackjack"], ["Basketball", "Volleyball"],
    ["Surfing", "Sailing"], ["Knitting", "Sewing"], ["Video games", "Board games"], ["Golf", "Bowling"], ["Painting", "Drawing"],
  ] },
  nature: { name: "Nature & weather", icon: "🌦️", pairs: [
    ["Rain", "Snow"], ["Sun", "Moon"], ["River", "Lake"], ["Forest", "Jungle"], ["Thunder", "Lightning"],
    ["Rose", "Tulip"], ["Wind", "Storm"], ["Island", "Peninsula"], ["Waterfall", "Fountain"], ["Cloud", "Fog"],
    ["Star", "Planet"], ["Sand", "Mud"], ["Tree", "Bush"], ["Rainbow", "Sunset"], ["Ice", "Glass"],
    ["Cactus", "Palm tree"], ["Cave", "Tunnel"], ["Earthquake", "Tsunami"],
  ] },
  screen: { name: "Movies & pop culture", icon: "🎬", pairs: [
    ["Superman", "Batman"], ["Harry Potter", "Lord of the Rings"], ["Netflix", "YouTube"], ["Instagram", "TikTok"], ["Vampire", "Zombie"],
    ["Pirate", "Viking"], ["Robot", "Alien"], ["Wizard", "Witch"], ["Ghost", "Skeleton"], ["Cowboy", "Knight"],
    ["Mermaid", "Fairy"], ["Dragon", "Dinosaur"], ["Christmas", "New Year"], ["Birthday", "Wedding"], ["Titanic", "Avatar"],
    ["Mickey Mouse", "Bugs Bunny"], ["Football World Cup", "Olympics"], ["Selfie", "Video call"], ["Podcast", "Radio"],
  ] },
};
