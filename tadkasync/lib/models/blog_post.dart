class BlogAuthor {
  final String name;
  final String avatar;

  const BlogAuthor({required this.name, required this.avatar});

  factory BlogAuthor.fromJson(Map<String, dynamic> json) {
    return BlogAuthor(
      name: json['name'] as String,
      avatar: json['avatar'] as String,
    );
  }

  Map<String, dynamic> toJson() => {'name': name, 'avatar': avatar};
}

class BlogPost {
  final String id;
  final String slug;
  final String title;
  final String excerpt;
  final String content;
  final String coverImage;
  final BlogAuthor author;
  final String date;
  final String readTime;
  final List<String> tags;
  final int views;

  const BlogPost({
    required this.id,
    required this.slug,
    required this.title,
    required this.excerpt,
    required this.content,
    required this.coverImage,
    required this.author,
    required this.date,
    required this.readTime,
    required this.tags,
    required this.views,
  });

  factory BlogPost.fromJson(Map<String, dynamic> json) {
    return BlogPost(
      id: json['id'] as String,
      slug: json['slug'] as String,
      title: json['title'] as String,
      excerpt: json['excerpt'] as String,
      content: json['content'] as String,
      coverImage: json['coverImage'] as String,
      author: BlogAuthor.fromJson(json['author'] as Map<String, dynamic>),
      date: json['date'] as String,
      readTime: json['readTime'] as String,
      tags: List<String>.from(json['tags'] as Iterable),
      views: json['views'] as int,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'slug': slug,
    'title': title,
    'excerpt': excerpt,
    'content': content,
    'coverImage': coverImage,
    'author': author.toJson(),
    'date': date,
    'readTime': readTime,
    'tags': tags,
    'views': views,
  };
}
